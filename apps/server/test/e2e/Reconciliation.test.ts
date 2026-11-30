import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Devnet } from "@bluechip/devnet/Devnet"
import { transfer } from "@bluechip/devnet/Tokens"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ChainFacts } from "../../src/modules/chainwatch/ChainFacts.ts"
import { Reconciliation } from "../../src/modules/ledger/Reconciliation.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_reconcile"))), {
  excludeTestServices: true, // Notifications fan out in the background on the real clock.
  timeout: "60 seconds"
})("reconciliation", (it) => {
  describe("Reconciliation.check", () => {
    it.effect("$40 from outside, seen by the chain watch: one deposit, and its notification", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const user = yield* (yield* TestUsers).make
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 40_000_000n)
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: user.account,
          amount: 40_000_000n
        })
        const log = sent.logs.find((entry) => entry.address.toLowerCase() === deployment.usdc.toLowerCase())!
        yield* (yield* ChainFacts).transferIn({
          blockNumber: sent.blockNumber,
          blockHash: sent.blockHash,
          txHash: sent.transactionHash,
          logIndex: log.logIndex,
          from: outsider as Address,
          to: user.account as Address,
          amount: 40_000_000n
        })

        const reconciliation = yield* Reconciliation
        yield* reconciliation.check({ userId: user.id })
        yield* reconciliation.check({ userId: user.id })
        const transfers = yield* user.client.transfers.list({ query: {} })
        const notified = yield* user.client.notifications.list({ query: {} }).pipe(
          Effect.repeat({
            until: (page) => page.items.some((item) => item.kind === "deposit"),
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        assert.deepStrictEqual(transfers.items.map((item) => [item.kind, item.amount, item.status]), [
          ["deposit", 40_000_000n, "confirmed"]
        ])
        assert.strictEqual(notified.items.filter((item) => item.kind === "deposit").length, 1)
      }))

    it.effect("$5 leaving the account by no trade or withdrawal: flagged as unexplained", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const user = yield* (yield* TestUsers).make
        const reconciliation = yield* Reconciliation
        // $20 deposited the way the chain watch sees deposits, so the account starts explained.
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 20_000_000n)
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: user.account,
          amount: 20_000_000n
        })
        const log = sent.logs.find((entry) => entry.address.toLowerCase() === deployment.usdc.toLowerCase())!
        yield* (yield* ChainFacts).transferIn({
          blockNumber: sent.blockNumber,
          blockHash: sent.blockHash,
          txHash: sent.transactionHash,
          logIndex: log.logIndex,
          from: outsider as Address,
          to: user.account as Address,
          amount: 20_000_000n
        })
        yield* reconciliation.check({ userId: user.id })

        yield* devnet.sendOut(user.account, "USDC", 5_000_000n)
        yield* reconciliation.check({ userId: user.id })
        const notified = yield* user.client.notifications.list({ query: {} }).pipe(
          Effect.repeat({
            until: (page) => page.items.some((item) => item.kind === "balanceUnexplained"),
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        assert.strictEqual(notified.items.filter((item) => item.kind === "balanceUnexplained").length, 1)
      }))
  })
})
