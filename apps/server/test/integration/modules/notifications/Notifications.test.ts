import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { Notifications } from "../../../../src/modules/notifications/Notifications.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { LiveEvents } from "../../../../src/platform/live/LiveEvents.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestDatabase } from "../../../utils/TestStores.ts"

layer(
  Layer.mergeAll(Notifications.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(Layer.merge(LiveEvents.layerMemory, WorkflowEngine.layerMemory)),
    Layer.provideMerge(TestDatabase)
  )
)("Notifications.add", (it) => {
  it.effect("tells the user's pages only once the notification is committed", () =>
    Effect.gen(function*() {
      const db = yield* Database
      const notifications = yield* Notifications
      const { userId } = yield* (yield* TestAccounts).make()
      const stream = yield* (yield* LiveEvents).subscribe(userId)

      // Renewals stay in the app, so no delivery starts.
      const draft = {
        kind: "sessionRenewed",
        body: "Its rules hold for another 90 days.",
        link: "/agents/agent_01m8np2zj4egc9eb898ajagwf7",
        subjectType: "agent",
        subjectId: "agent_01m8np2zj4egc9eb898ajagwf7"
      } as const

      yield* db.transaction(() =>
        Effect.andThen(
          notifications.add(userId, {
            ...draft,
            title: "Rolled back was renewed",
            dedupeKey: `sessionRenewed:${userId}:rolled-back`
          }),
          Effect.fail("rolled back")
        )
      ).pipe(Effect.flip)
      yield* notifications.add(userId, {
        ...draft,
        title: "Kept was renewed",
        dedupeKey: `sessionRenewed:${userId}:kept`
      })

      const told = yield* stream.pipe(Stream.take(1), Stream.runCollect)
      assert.deepStrictEqual(told.map((event) => event._tag === "NotificationAdded" ? event.notification.title : ""), [
        "Kept was renewed"
      ])
    }).pipe(Effect.scoped))
})
