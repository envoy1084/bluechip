import { assert, describe, layer } from "@effect/vitest"
import { eq, sql } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { gunzipSync } from "node:zlib"
import { typeid } from "typeid-js"
import { conversations } from "../../src/modules/assistant/tables.ts"
import { archiveKey, History } from "../../src/modules/history/History.ts"
import { usageEvents, userPlans } from "../../src/modules/plans/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../src/platform/storage/ObjectStorage.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Old history can't be made through the front door without moving every clock years back, so these tests write
// the old rows themselves, then read what bluechip kept.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_history"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("history", (it) => {
  describe("History.archive", () => {
    it.effect("March 2021's usage, past its 25 months: archived, read back whole, its month dropped, once", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const user = yield* (yield* TestUsers).make
        yield* db.execute(
          sql`select bluechip_ensure_partition('usage_events', '2021_03', '2021-03-01Z', '2021-04-01Z')`
        )
        const march = DateTime.makeUnsafe("2021-03-01T00:00:00Z")
        yield* db.insert(usageEvents).values([1, 2, 3].map((n) => ({
          id: crypto.randomUUID(),
          userId: user.id as `user_${string}`,
          meter: "assistant.usd" as const,
          quantity: 1,
          fact: `old-${n}`,
          period: "2021-03-01",
          plan: "free",
          version: 1,
          at: march,
          recordedAt: march
        })))
        const history = yield* History
        const now = DateTime.makeUnsafe("2026-11-30T00:00:00Z")

        const first = yield* history.archive(now)
        const again = yield* history.archive(now)
        const manifest = yield* (yield* ObjectStorage).get(archiveKey("usage_events", "2021_03", "manifest.json"))
        const part = yield* (yield* ObjectStorage).get(
          archiveKey("usage_events", "2021_03", "part-00001.jsonl.gz")
        )
        const left = yield* db.execute<{ readonly table: string | null }>(
          sql`select to_regclass('usage_events_2021_03')::text as table`
        )

        assert.deepStrictEqual([first.includes("usage_events_2021_03"), again.includes("usage_events_2021_03")], [
          true,
          false
        ])
        assert.strictEqual(JSON.parse(Buffer.from(Option.getOrThrow(manifest).body).toString()).rows, 3)
        assert.deepStrictEqual(
          gunzipSync(Option.getOrThrow(part).body).toString().trim().split("\n").map((line) => JSON.parse(line).fact)
            .sort(),
          ["old-1", "old-2", "old-3"]
        )
        assert.strictEqual(left.rows[0]?.table, null)
      }))
  })

  describe("History.forgetChats", () => {
    it.effect("on free (90 days): a conversation untouched 91 days goes, one from yesterday stays", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const user = yield* (yield* TestUsers).make
        const now = yield* DateTime.now
        const conversation = (id: `conversation_${string}`, updatedAt: DateTime.Utc) => ({
          id,
          userId: user.id as `user_${string}`,
          agentId: null,
          surface: "web" as const,
          title: null,
          createdAt: updatedAt,
          updatedAt,
          archivedAt: null
        })
        const old = typeid("conversation").toString() as `conversation_${string}`
        const recent = typeid("conversation").toString() as `conversation_${string}`
        yield* db.insert(conversations).values([
          conversation(old, DateTime.subtract(now, { days: 91 })),
          conversation(recent, DateTime.subtract(now, { days: 1 }))
        ])

        const forgotten = yield* (yield* History).forgetChats(now, { userId: user.id })
        const kept = yield* db.select({ id: conversations.id }).from(conversations)
          .where(eq(conversations.userId, user.id as `user_${string}`))

        assert.deepStrictEqual([forgotten, kept.map((row) => row.id)], [1, [recent]])
      }))
    it.effect("Pro ended 10 days ago: a conversation untouched 91 days stays, within the grace", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const user = yield* (yield* TestUsers).make
        const now = yield* DateTime.now
        yield* db.insert(userPlans).values({
          id: crypto.randomUUID(),
          userId: user.id as `user_${string}`,
          plan: "pro",
          version: 1,
          source: "billing",
          reason: null,
          from: DateTime.subtract(now, { days: 40 }),
          until: DateTime.subtract(now, { days: 10 })
        })
        const old = typeid("conversation").toString() as `conversation_${string}`
        const at = DateTime.subtract(now, { days: 91 })
        yield* db.insert(conversations).values({
          id: old,
          userId: user.id as `user_${string}`,
          agentId: null,
          surface: "web",
          title: null,
          createdAt: at,
          updatedAt: at,
          archivedAt: null
        })

        const forgotten = yield* (yield* History).forgetChats(now, { userId: user.id })

        assert.strictEqual(forgotten, 0)
      }))

    it.effect("Pro ended 31 days ago, past the grace: a conversation untouched 91 days goes", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const user = yield* (yield* TestUsers).make
        const now = yield* DateTime.now
        yield* db.insert(userPlans).values({
          id: crypto.randomUUID(),
          userId: user.id as `user_${string}`,
          plan: "pro",
          version: 1,
          source: "billing",
          reason: null,
          from: DateTime.subtract(now, { days: 61 }),
          until: DateTime.subtract(now, { days: 31 })
        })
        const old = typeid("conversation").toString() as `conversation_${string}`
        const at = DateTime.subtract(now, { days: 91 })
        yield* db.insert(conversations).values({
          id: old,
          userId: user.id as `user_${string}`,
          agentId: null,
          surface: "web",
          title: null,
          createdAt: at,
          updatedAt: at,
          archivedAt: null
        })

        const forgotten = yield* (yield* History).forgetChats(now, { userId: user.id })

        assert.strictEqual(forgotten, 1)
      }))
  })
})
