import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { transfer } from "@bluechip/devnet/Tokens"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ChainFacts } from "../../../../src/modules/chainwatch/ChainFacts.ts"
import { watch } from "../../../../src/modules/chainwatch/ChainWatch.ts"
import { AccountBalances } from "../../../../src/modules/portfolio/AccountBalances.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// A devnet of the file's own: a reorganisation must never touch the worker's shared chain.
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
  Layer.mergeAll(ChainFacts.layer.pipe(Layer.provide(AccountBalances.layer)), TestAccounts.layer).pipe(
    Layer.provideMerge(TestEventLog),
    Layer.provide(WatchConfig),
    Layer.provideMerge(DevnetTest.layerIsolated)
  ),
  { excludeTestServices: true } // The watch's heartbeat and new accounts run on the real clock.
)("ChainWatch", (it) => {
  describe("a reorganisation", () => {
    it.effect("orphans a recorded transfer: its fact reverted, once", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 2_000_000n)
        const started = yield* DateTime.now
        yield* Effect.forkScoped(watch)
        yield* accounts.awaitWatch(started)
        yield* transfer(devnet.anvil, deployment, { token: "USDC", from: outsider, to: address, amount: 2_000_000n })
        yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 1, schedule: Schedule.spaced("100 millis") })
        )

        yield* devnet.anvil.request("anvil_reorg", [1, []])
        const facts = yield* accounts.factsOf(userId).pipe(
          Effect.repeat({ until: (rows) => rows.length === 0, schedule: Schedule.spaced("100 millis") })
        )
        const events = yield* (yield* EventLog).read({ userId, limit: 10 })

        assert.deepStrictEqual(facts, [])
        assert.deepStrictEqual(events.map((envelope) => envelope.event._tag), [
          "TransferSeen",
          "DepositReceived",
          "ChainFactReverted"
        ])
        const reverted = events[2]!.event
        assert.strictEqual(reverted._tag === "ChainFactReverted" && reverted.eventId, events[0]!.id)
      }).pipe(Effect.scoped))
  })
})
