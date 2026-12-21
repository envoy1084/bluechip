import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Devnet } from "@bluechip/devnet/Devnet"
import { transfer } from "@bluechip/devnet/Tokens"
import type { Address } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ActivityProjection } from "../../src/modules/activity/ActivityProjection.ts"
import { ChainFacts } from "../../src/modules/chainwatch/ChainFacts.ts"
import { Reconciliation } from "../../src/modules/ledger/Reconciliation.ts"
import { ledgerAdjustments } from "../../src/modules/ledger/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"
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

    it.effect("GET /api/activity after a $25 deposit is booked: listed as cash in", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const user = yield* (yield* TestUsers).make
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 25_000_000n)
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: user.account,
          amount: 25_000_000n
        })
        const log = sent.logs.find((entry) => entry.address.toLowerCase() === deployment.usdc.toLowerCase())!
        yield* (yield* ChainFacts).transferIn({
          blockNumber: sent.blockNumber,
          blockHash: sent.blockHash,
          txHash: sent.transactionHash,
          logIndex: log.logIndex,
          from: outsider as Address,
          to: user.account as Address,
          amount: 25_000_000n
        })
        yield* (yield* Reconciliation).check({ userId: user.id })
        yield* ActivityProjection.use((projection) => projection.catchUp).pipe(
          Effect.provide(ActivityProjection.layer)
        )

        const page = yield* user.client.activity.list({ query: { kind: "cash" } })

        assert.deepStrictEqual(
          page.items.map((item) => item._tag === "Withdrawal" && [item.transfer.kind, item.transfer.amount]),
          [["deposit", 25_000_000n]]
        )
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

    it.effect("a $10 buy of yours with bluechip's fee: the fee's transfer explained, nothing flagged", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        yield* devnet.alignPools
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
        const request = yield* user.client.trades.prepare({
          payload: {
            requestId: crypto.randomUUID() as never,
            symbol: "NVDA",
            side: "buy",
            amount: { usdc: Usdc.make(10_000_000n) }
          }
        })
        const bought = yield* user.client.trades.confirm({
          params: { id: request.id },
          payload: { credential: user.passkey.assert(request.options["challenge"] as string) }
        })
        yield* user.client.trades.trade({ params: { id: bought.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "confirming" && current.status !== "sending",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )

        yield* reconciliation.check({ userId: user.id })
        const adjusted = yield* (yield* Database).select().from(ledgerAdjustments)
          .where(eq(ledgerAdjustments.userId, user.id as `user_${string}`))

        assert.deepStrictEqual(adjusted, [])
      }))

    it.effect("a month of Plus paid for: its $9 to the treasury explained, nothing flagged", () =>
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
        const checkout = yield* user.client.billing.checkout({
          payload: { requestId: crypto.randomUUID() as never, plan: "plus", period: "month" }
        })
        yield* user.client.billing.confirm({
          params: { id: checkout.id },
          payload: { credential: user.passkey.assert(checkout.options["challenge"] as string) }
        })
        yield* user.client.billing.mine().pipe(
          Effect.repeat({
            until: (current) => current.payments[0]?.status !== "pending",
            schedule: Schedule.spaced("250 millis"),
            times: 80
          })
        )

        yield* reconciliation.check({ userId: user.id })
        const adjusted = yield* (yield* Database).select().from(ledgerAdjustments)
          .where(eq(ledgerAdjustments.userId, user.id as `user_${string}`))

        assert.deepStrictEqual(adjusted, [])
      }))
  })
})
