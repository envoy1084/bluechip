import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { typeid } from "typeid-js"
import { Notifications } from "../../src/modules/notifications/Notifications.ts"
import { notificationDeliveries, notifications } from "../../src/modules/notifications/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_notification_deliveries"))), {
  excludeTestServices: true, // Deliveries run as workflows on the real clock.
  timeout: "60 seconds"
})("notification deliveries", (it) => {
  describe("Notifications.add", () => {
    it.effect("added again while a delivery stored before was never started: that delivery goes out", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const db = yield* Database
        const draft = {
          kind: "deposit",
          title: "$100 arrived",
          body: "100 USDC reached your account.",
          link: "/portfolio",
          subjectType: null,
          subjectId: null,
          dedupeKey: `deposit:${user.id}:stopped`
        } as const
        // What an add that stopped after its commit, before starting its delivery, leaves behind.
        const now = yield* DateTime.now
        const [stored] = yield* db.insert(notifications).values({
          id: typeid("notification").toString() as never,
          userId: user.id as never,
          kind: draft.kind,
          severity: "important",
          title: draft.title,
          body: draft.body,
          link: draft.link,
          subjectType: null,
          subjectId: null,
          dedupeKey: draft.dedupeKey,
          createdAt: now,
          readAt: null
        }).returning()
        yield* db.insert(notificationDeliveries).values({
          id: typeid("delivery").toString() as never,
          notificationId: stored!.id,
          channel: "telegram",
          status: "pending",
          error: null,
          at: now
        })

        const added = yield* (yield* Notifications).add(user.id, draft)
        const statuses = yield* db.select({ status: notificationDeliveries.status }).from(notificationDeliveries)
          .where(eq(notificationDeliveries.notificationId, stored!.id)).pipe(
            Effect.repeat({
              until: (rows) => rows.every((row) => row.status !== "pending"),
              schedule: Schedule.spaced("250 millis"),
              times: 40
            })
          )

        assert.strictEqual(added, undefined)
        // No Telegram linked: nowhere to send it, so skipped rather than left pending.
        assert.deepStrictEqual(statuses, [{ status: "skipped" }])
      }))
  })
})
