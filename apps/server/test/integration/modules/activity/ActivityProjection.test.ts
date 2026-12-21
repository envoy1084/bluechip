import { TradeId, TransferId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { ActivityProjection } from "../../../../src/modules/activity/ActivityProjection.ts"
import { activityItems } from "../../../../src/modules/activity/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { deposit, newUser, ownedBy, settled, withdrawn } from "../../../fixtures/Events.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

// Only this file rebuilds the projection, and it reads back its own users' items.
layer(ActivityProjection.layer.pipe(Layer.provideMerge(TestEventLog)))("ActivityProjection", (it) => {
  const itemsOf = Effect.fnUntraced(function*(userId: string) {
    const db = yield* Database
    return yield* db.select({ kind: activityItems.kind, refId: activityItems.refId }).from(activityItems)
      .where(eq(activityItems.userId, userId as `user_${string}`)).orderBy(activityItems.at)
  })

  describe("catchUp", () => {
    it.effect("a settled trade, a deposit and a withdrawal become items, the deposit by its transaction", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const user = newUser()
        const tradeId = TradeId.make(typeid("trade").toString())
        const transferId = TransferId.make(typeid("transfer").toString())
        yield* log.write(settled(tradeId), ownedBy(user))
        yield* log.write(deposit(100n), ownedBy(user))
        yield* log.write(withdrawn(transferId), ownedBy(user))

        yield* (yield* ActivityProjection).catchUp

        assert.deepStrictEqual(yield* itemsOf(user), [
          { kind: "trade", refId: tradeId },
          { kind: "deposit", refId: `0x${"ab".repeat(32)}` },
          { kind: "withdrawal", refId: transferId }
        ])
      }))
  })

  describe("rebuild", () => {
    it.effect("replaying the log reproduces the projection, each item once", () =>
      Effect.gen(function*() {
        const log = yield* EventLog
        const projection = yield* ActivityProjection
        const user = newUser()
        yield* log.write(settled(), ownedBy(user))
        yield* log.write(withdrawn(), ownedBy(user))
        yield* projection.catchUp
        const before = yield* itemsOf(user)

        yield* projection.rebuild
        yield* projection.catchUp

        assert.deepStrictEqual(yield* itemsOf(user), before)
      }))
  })
})
