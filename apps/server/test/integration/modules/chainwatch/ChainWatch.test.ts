import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { currentContracts } from "@bluechip/chain/Deployment"
import { recoveryDelayPolicyAbi } from "@bluechip/chain/policies/Deployed"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { transfer } from "@bluechip/devnet/Tokens"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { encodeFunctionData, type Hex } from "viem"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ChainFacts } from "../../../../src/modules/chainwatch/ChainFacts.ts"
import { watch } from "../../../../src/modules/chainwatch/ChainWatch.ts"
import { AccountBalances } from "../../../../src/modules/portfolio/AccountBalances.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// The watch on this worker's devnet over Anvil's WebSocket, writing facts as soon as they land (no confirmations: the
// devnet mines a block per transaction and no more).
const WatchConfig = Layer.unwrap(Effect.gen(function*() {
  const devnet = yield* Devnet
  return ConfigProvider.layer(ConfigProvider.fromEnvRecord({
    BASE_WS_URL: devnet.rpcUrl.replace(/^http/, "ws"),
    CONFIRMATIONS: "0",
    CHUNK_SIZE: "500",
    // Only this file's accounts: the test database is shared with every other file's.
    CHAIN_WATCH_ACCOUNTS_SINCE: DateTime.formatIso(yield* DateTime.now)
  }))
}))

layer(
  Layer.mergeAll(ChainFacts.layer.pipe(Layer.provideMerge(AccountBalances.layer)), TestAccounts.layer).pipe(
    Layer.provideMerge(TestEventLog),
    Layer.provide(WatchConfig),
    Layer.provideMerge(DevnetTest.layer)
  ),
  { excludeTestServices: true } // The watch's heartbeat and new accounts run on the real clock.
)("ChainWatch", (it) => {
  describe("USDC into an account", () => {
    it.effect("from an outsider: seen, and a deposit, once", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 25_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: address,
          amount: 25_000_000n
        })
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(facts.map((row) => [row.kind, row.txHash]), [["transfer", sent.transactionHash]])
        assert.deepStrictEqual(events.map((envelope) => envelope.event), [
          {
            _tag: "TransferSeen",
            asset: "USDC",
            direction: "in",
            counterparty: outsider as Address,
            amount: 25_000_000n,
            txHash: sent.transactionHash,
            blockNumber: sent.blockNumber,
            logIndex: facts[0]!.logIndex
          },
          {
            _tag: "DepositReceived",
            asset: "USDC",
            amount: 25_000_000n,
            txHash: sent.transactionHash,
            from: outsider as Address,
            logIndex: facts[0]!.logIndex
          }
        ])
      }).pipe(Effect.scoped))

    it.effect("a deposit just after the balance was read: the next read shows it, not the 15 s cache", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const balances = yield* AccountBalances
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 25_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)
        const before = yield* balances.of(address as Hex)

        yield* transfer(devnet.anvil, deployment, { token: "USDC", from: outsider, to: address, amount: 25_000_000n })
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )
        const after = yield* balances.of(address as Hex)

        assert.deepStrictEqual([before.get("USDC"), after.get("USDC")], [0n, 25_000_000n])
      }).pipe(Effect.scoped))

    it.effect("from a pool: seen, not a deposit", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const pool = deployment.stocks[0]!.pool!.address
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        yield* transfer(devnet.anvil, deployment, { token: "USDC", from: pool, to: address, amount: 1_000_000n })
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(events.map((envelope) => envelope.event._tag), ["TransferSeen"])
      }).pipe(Effect.scoped))

    it.effect("between two outsiders: nothing recorded", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const [outsider, other] = [privateKeyToAddress(generatePrivateKey()), privateKeyToAddress(generatePrivateKey())]
        yield* devnet.fund(outsider, "USDC", 3_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        // The account's transfer after the outsiders' one: once it is recorded, the earlier one was handled too.
        yield* transfer(devnet.anvil, deployment, { token: "USDC", from: outsider, to: other, amount: 2_000_000n })
        const own = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: address,
          amount: 1_000_000n
        })
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )

        assert.deepStrictEqual(facts.map((row) => row.txHash), [own.transactionHash])
      }).pipe(Effect.scoped))

    it.effect("while the watch was down: backfilled when it reconnects, once", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 4_000_000n)
        const started = yield* DateTime.now
        const first = yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)
        yield* transfer(devnet.anvil, deployment, { token: "USDC", from: outsider, to: address, amount: 1_000_000n })
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 1, schedule: Schedule.spaced("100 millis") })
        )

        yield* Fiber.interrupt(first)
        const missed = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: address,
          amount: 3_000_000n
        })
        yield* Effect.forkScoped(watch)
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length >= 2, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, types: ["DepositReceived"], limit: 10 })

        assert.deepStrictEqual(facts[1]!.txHash, missed.transactionHash)
        assert.deepStrictEqual(
          events.map((envelope) => envelope.event._tag === "DepositReceived" && envelope.event.amount),
          [
            1_000_000n,
            3_000_000n
          ]
        )
      }).pipe(Effect.scoped))

    it.effect("to an account made after the watch started: seen without a restart", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 1_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        const { address, userId } = yield* accounts.make()
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: address,
          amount: 1_000_000n
        })
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )

        assert.deepStrictEqual(facts.map((row) => row.txHash), [sent.transactionHash])
      }).pipe(Effect.scoped))

    it.effect("to an account made after one dated a day ahead (a runner's clock running fast): still seen", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 1_000_000n)
        yield* accounts.make(undefined, DateTime.add(yield* DateTime.now, { days: 1 }))
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        const { address, userId } = yield* accounts.make()
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: address,
          amount: 1_000_000n
        })
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length > 0, schedule: Schedule.spaced("100 millis") })
        )

        assert.deepStrictEqual(facts.map((row) => row.txHash), [sent.transactionHash])
      }).pipe(Effect.scoped))
  })

  describe("a stock into or out of an account", () => {
    it.effect("0.5 NVDA from an outsider, then 0.2 back out: both seen, in shares", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "NVDA", 50_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        const received = yield* transfer(devnet.anvil, deployment, {
          token: "NVDA",
          from: outsider,
          to: address,
          amount: 50_000_000n
        })
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "NVDA",
          from: address,
          to: outsider,
          amount: 20_000_000n
        })
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 2, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(
          events.map(({ event }) =>
            event._tag === "TransferSeen" && [event.asset, event.direction, event.amount, event.txHash]
          ),
          [
            ["NVDA", "in", 50_000_000n, received.transactionHash],
            ["NVDA", "out", 20_000_000n, sent.transactionHash]
          ]
        )
      }).pipe(Effect.scoped))

    it.effect("0.5 NVDA in, then 0.2 out, while the watch was down: both backfilled when it reconnects", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "NVDA", 50_000_000n)
        const started = yield* DateTime.now
        const first = yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)
        yield* Fiber.interrupt(first)

        const received = yield* transfer(devnet.anvil, deployment, {
          token: "NVDA",
          from: outsider,
          to: address,
          amount: 50_000_000n
        })
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "NVDA",
          from: address,
          to: outsider,
          amount: 20_000_000n
        })
        yield* Effect.forkScoped(watch)
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 2, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(
          events.map(({ event }) =>
            event._tag === "TransferSeen" && [event.asset, event.direction, event.amount, event.txHash]
          ),
          [
            ["NVDA", "in", 50_000_000n, received.transactionHash],
            ["NVDA", "out", 20_000_000n, sent.transactionHash]
          ]
        )
      }).pipe(Effect.scoped))
  })

  describe("the recovery policy", () => {
    it.effect("a recovery requested, then cancelled: both, in order", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const callHash: Hex = `0x${"5e".repeat(32)}`
        const policy = currentContracts(deployment).recoveryDelayPolicy
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)

        yield* devnet.anvil.setBalance(address, 10n ** 18n)
        for (const functionName of ["request", "cancel"] as const) {
          yield* devnet.anvil.impersonating(
            address,
            devnet.anvil.send(functionName, {
              from: address,
              to: policy,
              data: encodeFunctionData({ abi: recoveryDelayPolicyAbi, functionName, args: [[callHash]] })
            })
          )
        }
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 2, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(
          events.map((envelope) =>
            envelope.event._tag === "RecoveryOnchain" && [envelope.event.kind, envelope.event.callHash]
          ),
          [["requested", callHash], ["cancelled", callHash]]
        )
      }).pipe(Effect.scoped))
  })
})
