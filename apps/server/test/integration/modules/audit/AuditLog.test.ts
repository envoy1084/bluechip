import { GENESIS_HASH } from "@bluechip/domain/audit/Audit"
import { AdminId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { type AuditInput, AuditLog, securityQuery } from "../../../../src/modules/audit/AuditLog.ts"
import { AuditVerifier } from "../../../../src/modules/audit/AuditVerifier.ts"
import { SupportAccess } from "../../../../src/modules/audit/SupportAccess.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventContext } from "../../../../src/platform/eventlog/EventContext.ts"
import { newUser } from "../../../fixtures/Events.ts"
import { TestAuditLog, TestEventLog } from "../../../utils/TestEventLog.ts"

const TestAudit = Layer.mergeAll(AuditVerifier.layer, SupportAccess.layer).pipe(
  Layer.provideMerge(TestAuditLog),
  Layer.provideMerge(TestEventLog)
)

// A user's pause of an agent, from the web.
const pause = (userId: AuditInput["userId"], summary = "Paused Momentum."): AuditInput => ({
  userId,
  actor: "user",
  via: "web",
  action: "agent.pause",
  target: { type: "agent", id: "agent_01" },
  outcome: "allowed",
  summary
})

// Changes a stored entry behind the log's back, as someone with the database's keys could: the trigger that refuses
// it is off for this transaction only.
const tamper = Effect.fnUntraced(function*(statement: ReturnType<typeof sql>) {
  const db = yield* Database
  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* tx.execute(sql`set local session_replication_role = replica`)
      yield* tx.execute(statement)
    })
  )
})

layer(TestAudit)("AuditLog", (it) => {
  describe("record", () => {
    it.effect("three entries chain, each after the one before", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()

        const entries = yield* Effect.forEach(["one", "two", "three"], (summary) =>
          audit.record(db, pause(user, summary)))

        assert.deepStrictEqual(
          [
            entries.map((entry) =>
              entry.prevHash
            ),
            yield* (yield* AuditVerifier).verify(user)
          ],
          [[GENESIS_HASH, entries[0]!.hash, entries[1]!.hash], null]
        )
      }))

    it.effect("entries written for one user at once still chain, in the order they took the head", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()

        yield* Effect.forEach(
          Array.from({ length: 10 }, (_, index) => String(index)),
          (summary) => audit.record(db, pause(user, summary)),
          { concurrency: 10 }
        )

        assert.deepStrictEqual(
          [(yield* audit.chain(user)).length, yield* (yield* AuditVerifier).verify(user)],
          [10, null]
        )
      }))

    it.effect("keeps a salted hash of the client's address and its browser's family, never the address", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const user = newUser()

        const entry = yield* (yield* AuditLog).record(db, pause(user)).pipe(Effect.provideService(EventContext, {
          requestId: "request-1",
          correlationId: "request-1",
          causationId: null,
          client: { address: "203.0.113.7", userAgent: "Mozilla/5.0 Firefox/140.0" }
        }))

        assert.deepStrictEqual(
          [
            entry.requestId,
            entry.client?.userAgent,
            /^[0-9a-f]{64}$/.test(entry.client?.ipHash ?? ""),
            JSON.stringify(entry).includes("203.0.113.7")
          ],
          ["request-1", "Firefox", true, false]
        )
      }))

    it.effect(
      "an action whose subject is in camel case (recoveryKey.add): recorded",
      () =>
        Effect.gen(function*() {
          const db = yield* Database
          const user = newUser()

          yield* (yield* AuditLog).record(db, { ...pause(user), action: "recoveryKey.add" })

          assert.deepStrictEqual((yield* (yield* AuditLog).chain(user)).map((entry) => entry.action), [
            "recoveryKey.add"
          ])
        })
    )
  })

  describe("the audit log table", () => {
    it.effect("refuses to change an entry", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const entry = yield* (yield* AuditLog).record(db, pause(newUser()))

        const refused = yield* db.execute(sql`update audit_log set summary = 'Nothing' where hash = ${entry.hash}`)
          .pipe(
            Effect.flip
          )

        assert.match(String(refused.cause ?? refused), /audit_log.* is append-only/)
      }))
  })

  describe("AuditVerifier.verify", () => {
    it.effect("finds an entry edited after the fact", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        yield* Effect.forEach(["one", "two", "three"], (summary) => audit.record(db, pause(user, summary)))

        const second = (yield* audit.chain(user))[1]!
        yield* tamper(sql`update audit_log set summary = 'Nothing happened.' where hash = ${second.hash}`)

        assert.strictEqual(yield* (yield* AuditVerifier).verify(user), 1)
      }))

    it.effect("finds an entry deleted after the fact", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        yield* Effect.forEach(["one", "two", "three"], (summary) => audit.record(db, pause(user, summary)))
        const second = (yield* audit.chain(user))[1]!

        yield* tamper(sql`delete from audit_log where hash = ${second.hash}`)

        assert.strictEqual(yield* (yield* AuditVerifier).verify(user), 1)
      }))
  })

  describe("AuditVerifier.verifyAll", () => {
    it.effect("reports a user whose chain breaks, and where", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        yield* Effect.forEach(["one", "two"], (summary) => audit.record(db, pause(user, summary)))
        const first = (yield* audit.chain(user))[0]!
        yield* tamper(sql`update audit_log set summary = 'Nothing happened.' where hash = ${first.hash}`)

        const breaks = yield* (yield* AuditVerifier).verifyAll

        assert.deepStrictEqual(breaks.filter((found) => found.userId === user), [{ userId: user, at: 0 }])
      }))
  })

  describe("page", () => {
    it.effect("the security log: sign-ins, owners, recoveries and agents' keys only", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        yield* audit.record(db, pause(user))
        yield* audit.record(db, { ...pause(user, "Locked Momentum."), action: "agent.lock" })

        const security = yield* audit.page(user, { ...securityQuery, size: 10 })

        assert.deepStrictEqual(security.items.map((entry) => entry.action), ["agent.lock"])
      }))

    it.effect("from is inclusive and to exclusive: an entry at the range's end is left out", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        const entry = yield* audit.record(db, pause(user))

        const ending = yield* audit.page(user, { to: entry.at, size: 10 })
        const starting = yield* audit.page(user, { from: entry.at, size: 10 })

        assert.deepStrictEqual(
          [ending.items.map((found) => found.id), starting.items.map((found) => found.id)],
          [[], [entry.id]]
        )
      }))

    it.effect("newest first, a page at a time", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const audit = yield* AuditLog
        const user = newUser()
        yield* Effect.forEach(["one", "two", "three"], (summary) => audit.record(db, pause(user, summary)))

        const first = yield* audit.page(user, { size: 2 })
        const second = yield* audit.page(user, { size: 2, before: first.nextPageToken! })

        assert.deepStrictEqual(
          [first.items.map((entry) => entry.summary), second.items.map((entry) => entry.summary), second.nextPageToken],
          [["three", "two"], ["one"], null]
        )
      }))
  })

  describe("SupportAccess.open", () => {
    it.effect("records support's opening of the history, with the reason given", () =>
      Effect.gen(function*() {
        const admin = AdminId.make(typeid("admin").toString())
        const user = newUser()

        const opened = yield* (yield* SupportAccess).open(
          { id: admin, role: "support" },
          user,
          "Ticket 4411: a trade the user didn't expect."
        )

        const [entry] = opened.audit.items
        assert.deepStrictEqual(
          [entry?.actor, entry?.actorId, entry?.action, entry?.reason],
          ["support", admin, "support.view", "Ticket 4411: a trade the user didn't expect."]
        )
      }))

    it.effect("an admin's opening is recorded as an admin's, not support's", () =>
      Effect.gen(function*() {
        const admin = AdminId.make(typeid("admin").toString())
        const user = newUser()

        const opened = yield* (yield* SupportAccess).open({ id: admin, role: "admin" }, user, "Checking a refund.")

        const [entry] = opened.audit.items
        assert.deepStrictEqual(
          [entry?.actor, entry?.actorId, entry?.summary],
          ["admin", admin, "An admin opened this account's history."]
        )
      }))
  })
})
