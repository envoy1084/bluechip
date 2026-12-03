/**
 * What an agent has counted onchain, policy by policy: USDC put into buys this UTC day (`TradeGuard`'s ledger) and
 * value lost to prices over the last seven days (`StandardRules`' slippage ledger, decayed), both kept under the agent
 * (`agentKey`) so they span its sessions; and Namera's trade count and gas this UTC day, in its session in force.
 *
 * @since 0.0.0
 */
import { PolicyUsage } from "@bluechip/domain/agents/Agent"
import { Usdc } from "@bluechip/domain/market/Units"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { slippageUsed } from "@bluechip/domain/policies/SlippageBudget"
import { trade } from "@bluechip/domain/policies/Trade"
import * as SessionHook from "@namera-ai/contracts/SessionHook"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Effect from "effect/Effect"
import { type Address, encodeAbiParameters, type Hex, keccak256 } from "viem"
import { ChainClient } from "../ChainClient.ts"
import { fromRaw } from "../Units.ts"
import { standardRulesAbi, tradeGuardAbi } from "./Deployed.ts"
import { required, USDC_TO_USD18 } from "./Rules.ts"

/**
 * What each counting policy of `spec` has used at `now` (Unix seconds), for the session `grant` on `account`.
 *
 * @stability experimental
 * @category reads
 * @since 0.0.0
 */
export const readUsage = Effect.fnUntraced(function*(options: {
  readonly spec: AgentSpec
  /** The agent's key (`agentKey`), which keys its rules' state. */
  readonly agent: Hex
  readonly account: Address
  readonly grant: Grant.Grant
  readonly now: number
}) {
  const chain = yield* ChainClient
  const { standardRules, tradeGuard } = chain.deployment.contracts

  // The guard keys the agent's day by the agent under the hook that charges it; its rules key their ledgers by the
  // agent under that hook too (Namera's `configKey`), each under the guard that calls them.
  const key = keccak256(
    encodeAbiParameters([{ type: "bytes32" }, { type: "address" }], [options.agent, SessionHook.addressV1])
  )
  const carries = (id: string) => options.spec.policies.some((entry) => entry.id === id)

  const [spent, ledger, status] = yield* chain.use("agent usage", (client) =>
    Promise.all([
      client.readContract({
        address: tradeGuard,
        abi: tradeGuardAbi,
        functionName: "spent",
        args: [options.agent, SessionHook.addressV1, options.account, BigInt(options.now)]
      }),
      carries("slippageBudget") ?
        client.readContract({
          address: standardRules,
          abi: standardRulesAbi,
          functionName: "slippageLedger",
          args: [tradeGuard, key, options.account]
        }) :
        undefined,
      Grant.getStatus(client, { grant: options.grant })
    ]))

  const limit = (kind: "rateLimit" | "gas") => status.limits.find((candidate) => candidate.kind === kind)
  const trades = limit("rateLimit")
  const gas = limit("gas")
  return [
    new PolicyUsage({
      policy: "trade",
      unit: "usd",
      // The guard counts cash in the token's own units: in the app's, rounded up, as used against a limit.
      used: fromRaw(chain.deployment, "USDC", spent, "up"),
      limit: required(options.spec, trade).dailyBudget
    }),
    ...(ledger === undefined ? [] : [
      new PolicyUsage({
        policy: "slippageBudget",
        unit: "usd",
        // The ledger counts USD × 1e18, rounded up to the cent's USDC unit as the budget is set.
        used: slippageUsed(
          { used: Usdc.make((ledger[0] + USDC_TO_USD18 - BigInt(1)) / USDC_TO_USD18), updatedAt: Number(ledger[1]) },
          options.now
        ),
        limit: null
      })
    ]),
    new PolicyUsage({
      policy: "tradesPerDay",
      unit: "count",
      used: trades?.used ?? BigInt(0),
      limit: trades?.budget ?? null
    }),
    new PolicyUsage({ policy: "gasBudget", unit: "wei", used: gas?.used ?? BigInt(0), limit: gas?.budget ?? null })
  ]
})
