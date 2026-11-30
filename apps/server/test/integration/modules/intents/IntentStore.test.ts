import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { Analytics } from "../../../../src/modules/analytics/Analytics.ts"
import { IntentStore } from "../../../../src/modules/intents/IntentStore.ts"
import { AgentJournal } from "../../../../src/modules/journal/AgentJournal.ts"
import { RecallIndex } from "../../../../src/modules/memory/RecallIndex.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { Embeddings } from "../../../../src/platform/embeddings/Embeddings.ts"
import { LiveEvents } from "../../../../src/platform/live/LiveEvents.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestAuditLog, TestEventLog } from "../../../utils/TestEventLog.ts"

layer(
  Layer.mergeAll(IntentStore.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(AgentJournal.layer, TestAuditLog, LiveEvents.layerMemory)),
    Layer.provide(RecallIndex.layer),
    Layer.provideMerge(Layer.mergeAll(TestEventLog, Embeddings.layerTest, Analytics.layerNoop)),
    Layer.provideMerge(DevnetTest.layer)
  )
)("IntentStore", (it) => {
  describe("advance", () => {
    it.effect("tells the user's pages of a change inside a transaction only once it's committed", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const store = yield* IntentStore
        const accounts = yield* TestAccounts
        const { userId } = yield* accounts.make()
        const row = (yield* store.find(yield* accounts.intent(userId)))!
        const stream = yield* (yield* LiveEvents).subscribe(userId)

        // As the desk settles a trade: its intent's end in the transaction that records the fill.
        yield* db.transaction(() => Effect.andThen(store.advance(row, { _tag: "Decide" }), Effect.fail("rolled back")))
          .pipe(Effect.flip)
        yield* db.transaction(() => store.advance(row, { _tag: "Cancelled" }))

        const told = yield* stream.pipe(Stream.take(1), Stream.runCollect)
        assert.deepStrictEqual(told.map((event) => event._tag === "IntentChanged" ? event.intent.status : event._tag), [
          "cancelled"
        ])
      }).pipe(Effect.scoped))
  })
})
