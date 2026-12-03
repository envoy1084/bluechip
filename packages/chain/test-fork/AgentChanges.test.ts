// An agent's changes on a fork of Base, each one owner operation through Namera's Smart Sessions: its rules changed
// and its window renewed in place (the same key and permission, so its day's spending carries), one agent removed,
// and Remove all, which also removes a session bluechip didn't make.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { sessionContracts } from "@bluechip/chain/Deployment"
import { baseDeployment } from "@bluechip/chain/deployments/Base"
import { singleCalls } from "@bluechip/chain/market/Calls"
import { quotePath } from "@bluechip/chain/market/Quotes"
import { changeCalls, lockCalls, removeSessionCalls, revokeCalls } from "@bluechip/chain/policies/Session"
import { readSpent } from "@bluechip/chain/policies/Usage"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { TestAgents } from "@bluechip/devnet/TestAgents"
import { assert, layer } from "@effect/vitest"
import * as SmartSession from "@namera-ai/contracts/SmartSession"
import * as SessionKey from "@namera-ai/sdk/keys/SessionKey"
import * as Policy from "@namera-ai/sdk/Policy"
import * as Session from "@namera-ai/sdk/Session"
import * as Effect from "effect/Effect"
import * as Struct from "effect/Struct"
import { toFunctionSelector } from "viem"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { agentSpec } from "./fixtures/Specs.ts"

const DEADLINE = 2n ** 40n
// Aerodrome's swap hook on Base reverts a swap with less than about 250,000 gas left after it: ample gas.
const AMPLE = { callGasLimit: 3_000_000n }
const contracts = sessionContracts(baseDeployment)

layer(DevnetTest.layerFork, { timeout: "180 seconds" })("an agent's changes on Base", (it) => {
  it.effect("its day's cash lowered to $100: the same session, and a $150 buy refused in validation", () =>
    Effect.gen(function*() {
      const before = agentSpec({ stocks: ["NVDA"], venues: ["pools"] })
      const after = agentSpec({ stocks: ["NVDA"], venues: ["pools"], dailyBudget: 100_000_000n })
      const agent = yield* (yield* TestAgents).make({ spec: before, funds: { USDC: 1_000_000_000n } })
      const change = changeCalls(baseDeployment, agent.grant, {
        agent: { key: agent.agent, lane: agent.lane },
        before: { spec: before, contracts },
        after: { spec: after, contracts }
      })

      yield* agent.owners.send(change.calls)
      const refusal = yield* agent.send(
        singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 150_000_000n,
          minOut: 1n,
          recipient: agent.account,
          deadline: DEADLINE
        }),
        AMPLE
      ).pipe(Effect.catchTag("DevnetError", Effect.die), Effect.flip)

      assert.deepStrictEqual(
        {
          permission: Session.getPermissionId(change.session),
          refusal: Struct.pick(refusal, ["_tag", "policy", "error"])
        },
        {
          permission: Session.getPermissionId(agent.grant.session),
          refusal: { _tag: "AgentRefused", policy: "trade", error: null }
        }
      )
    }))

  it.effect("renewed for 90 days: its window moves, today's spending carries, and it trades on", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const spec = agentSpec({ stocks: ["NVDA"], venues: ["pools"] })
      const agent = yield* (yield* TestAgents).make({ spec, funds: { USDC: 1_000_000_000n } })
      const quoted = yield* quotePath(chain, ["USDC", "NVDA"], 50_000_000n)
      const buy = singleCalls(baseDeployment, {
        tokenIn: "USDC",
        tokenOut: "NVDA",
        amountIn: 50_000_000n,
        minOut: (quoted * 98n) / 100n,
        recipient: agent.account,
        deadline: DEADLINE
      })
      yield* agent.send(buy, AMPLE)
      const now = Number((yield* chain.use("latest block", (client) => client.getBlock())).timestamp)
      const spent = yield* readSpent({ agent: agent.agent, account: agent.account, contracts, now })
      const validUntil = now + 90 * 24 * 60 * 60
      const permission = Session.getPermissionId(agent.grant.session)

      yield* agent.owners.send(
        changeCalls(baseDeployment, agent.grant, {
          agent: { key: agent.agent, lane: agent.lane },
          before: { spec, contracts },
          after: { spec, contracts },
          validUntil
        }).calls
      )
      const carried = yield* readSpent({ agent: agent.agent, account: agent.account, contracts, now })
      const validity = yield* chain.use("read the session's window", (client) =>
        client.readContract({
          address: SmartSession.addressV1,
          abi: SmartSession.abiV1,
          functionName: "getSessionValidity",
          args: [permission, agent.account]
        }))
      const receipt = yield* agent.send(buy, AMPLE)

      assert.deepStrictEqual(
        { spent, carried, validUntil: validity[1], traded: receipt.success },
        { spent: 50_000_000n, carried: 50_000_000n, validUntil, traded: true }
      )
    }))

  it.effect("removed: its session is gone, and its key can send nothing", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const agent = yield* (yield* TestAgents).make({
        spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
        funds: { USDC: 1_000_000_000n }
      })

      yield* agent.owners.send(revokeCalls(agent.grant))
      const enabled = yield* chain.use("read the session", (client) =>
        client.readContract({
          address: SmartSession.addressV1,
          abi: SmartSession.abiV1,
          functionName: "isPermissionEnabled",
          args: [Session.getPermissionId(agent.grant.session), agent.account]
        }))
      const sent = yield* agent.send(
        singleCalls(baseDeployment, {
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 50_000_000n,
          minOut: 1n,
          recipient: agent.account,
          deadline: DEADLINE
        }),
        AMPLE
      ).pipe(Effect.result)

      assert.deepStrictEqual({ enabled, sent: sent._tag }, { enabled: false, sent: "Failure" })
    }))

  it.effect("Remove all: both agents and a session another app enabled, in one operation", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const agents = yield* TestAgents
      const first = yield* agents.make({
        spec: agentSpec({ stocks: ["NVDA"], venues: ["pools"] }),
        lane: 1,
        funds: { USDC: 1_000_000_000n }
      })
      const second = yield* agents.make({
        spec: agentSpec({ stocks: ["AAPL"], venues: ["pools"] }),
        lane: 2,
        on: first
      })
      const foreign = Session.from({
        signer: SessionKey.ecdsa(privateKeyToAccount(generatePrivateKey()).address),
        validUntil: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
        policies: [
          Policy.call({
            to: baseDeployment.usdc,
            selector: toFunctionSelector("function approve(address spender, uint256 amount)")
          })
        ]
      })
      yield* first.owners.send(lockCalls(foreign))
      const permissions = [first.grant.session, second.grant.session, foreign].map(Session.getPermissionId)

      yield* first.owners.send([
        ...revokeCalls(first.grant),
        ...revokeCalls(second.grant),
        ...removeSessionCalls([Session.getPermissionId(foreign)])
      ])

      const enabled = yield* chain.use(
        "read the sessions",
        (client) =>
          Promise.all(permissions.map((permission) =>
            client.readContract({
              address: SmartSession.addressV1,
              abi: SmartSession.abiV1,
              functionName: "isPermissionEnabled",
              args: [permission, first.account]
            })
          ))
      )
      assert.deepStrictEqual(enabled, [false, false, false])
    }))
})
