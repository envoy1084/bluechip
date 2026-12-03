// Sessions on an account that bluechip didn't make. Smart Sessions holds an account's sessions by permission id; the
// daily check reads them (`Grant.list`) and compares them with every session bluechip made for the account: its
// agents' (each lock, change and renewal), the recovery key's and the guard's. One it didn't make is told to the
// person once (`ForeignSessionFound`, a security notification) and listed until the account no longer holds it, so
// Remove all agents removes it too.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ForeignSession } from "@bluechip/domain/agents/Agent"
import type { Address as DomainAddress, UserId } from "@bluechip/domain/Ids"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Session from "@namera-ai/sdk/Session"
import { and, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import type { Address, Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { accounts, passkeys } from "../accounts/tables.ts"
import { RecoveryOperations } from "../recovery/RecoveryOperations.ts"
import { recoveryKeys } from "../recovery/tables.ts"
import { agents, agentSessions, foreignSessions } from "./tables.ts"

/** Sessions on accounts that bluechip didn't make. */
export class ForeignSessions extends Context.Service<ForeignSessions, {
  /**
   * Reads every account's sessions (or one user's) and records those bluechip didn't make: a new one is told
   * once, one the account no longer holds is closed. An account Base didn't answer for is skipped until the next check.
   */
  readonly check: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<{
    readonly checked: number
    readonly found: number
    readonly skipped: number
  }>
  /** The user's sessions bluechip didn't make, still held when last checked. */
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<ForeignSession>>
}>()("@bluechip/server/ForeignSessions") {
  static readonly layer = Layer.effect(
    ForeignSessions,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const events = yield* EventLog
      const recovery = yield* RecoveryOperations

      // Every session bluechip made for the user, by permission id (lowercase): agents' sessions, and the recovery
      // key's and guard's, rebuilt from their rows as they were locked.
      const madeBy = Effect.fnUntraced(function*(userId: UserId) {
        const owned = userId as `user_${string}`
        const agentIds = yield* db.select({ id: agentSessions.permissionId }).from(agentSessions)
          .innerJoin(agents, eq(agents.id, agentSessions.agentId))
          .where(and(eq(agents.userId, owned), isNotNull(agentSessions.permissionId))).pipe(Effect.orDie)
        const keys = yield* db.select({
          id: recoveryKeys.id,
          guard: recoveryKeys.guardAddress,
          key: passkeys.publicKey
        })
          .from(recoveryKeys).innerJoin(passkeys, eq(passkeys.id, recoveryKeys.passkeyId))
          .where(and(eq(recoveryKeys.userId, owned), ne(recoveryKeys.status, "draft"))).pipe(Effect.orDie)

        const made = new Set(agentIds.map((row) => row.id!.toLowerCase()))
        for (const key of keys) {
          const built = recovery.sessions({ id: key.id, recoveryKey: key.key as Hex, guard: key.guard as Address })
          made.add(Session.getPermissionId(built.recovery).toLowerCase())
          made.add(Session.getPermissionId(built.guard).toLowerCase())
        }
        return made
      })

      const checkOne = Effect.fnUntraced(function*(userId: UserId, account: Address) {
        const listed = yield* chain.use(
          "list an account's sessions",
          (client) => Grant.list(client as never, { account })
        )
        const made = yield* madeBy(userId)
        const held = new Set(listed.map((session) => session.id.toLowerCase()))
        const foreign = [...held].filter((id) => !made.has(id))
        const now = yield* DateTime.now

        const found = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const owned = userId as `user_${string}`
            const open = yield* tx.select().from(foreignSessions)
              .where(and(eq(foreignSessions.userId, owned), isNull(foreignSessions.goneAt)))
            const gone = open.filter((row) => !held.has(row.permissionId)).map((row) => row.id)
            if (gone.length > 0) {
              yield* tx.update(foreignSessions).set({ goneAt: now }).where(inArray(foreignSessions.id, gone))
            }

            let found = 0
            for (const permissionId of foreign) {
              if (open.some((row) => row.permissionId === permissionId)) continue
              // Found again after it was gone: the same row opens again, and it is told again.
              const [row] = yield* tx.insert(foreignSessions).values({
                id: typeid("foreignsession").toString() as `foreignsession_${string}`,
                userId: owned,
                permissionId,
                foundAt: now
              }).onConflictDoUpdate({
                target: [foreignSessions.userId, foreignSessions.permissionId],
                set: { foundAt: now, goneAt: null }
              }).returning()
              yield* events.append(tx, { _tag: "ForeignSessionFound", permissionId: row!.permissionId }, {
                userId,
                account: account as DomainAddress
              })
              found++
            }
            return found
          })
        ).pipe(Effect.orDie)
        if (found > 0) yield* events.wake
        return found
      })

      const check = Effect.fn("ForeignSessions.check")(function*(options?: { readonly userId?: UserId | undefined }) {
        // Every account, deployed or not as bluechip last saw it: one deployed since lists its sessions, one never
        // deployed lists none.
        const rows = yield* db.select({ userId: accounts.userId, address: accounts.address }).from(accounts).where(
          options?.userId === undefined ? undefined : eq(accounts.userId, options.userId as `user_${string}`)
        ).pipe(Effect.orDie)

        let found = 0
        let skipped = 0
        for (const row of rows) {
          const result = yield* checkOne(row.userId as UserId, row.address as Address).pipe(
            Effect.catchTag(
              "ChainError",
              (error) => Effect.as(Effect.logWarning(`Foreign sessions: ${row.userId} wasn't read`, error), null)
            )
          )
          if (result === null) skipped++
          else found += result
        }
        yield* Effect.annotateCurrentSpan({ checked: rows.length - skipped, found, skipped })
        return { checked: rows.length - skipped, found, skipped }
      })

      const list = Effect.fn("ForeignSessions.list")(function*(userId: UserId) {
        const rows = yield* db.select().from(foreignSessions).where(
          and(eq(foreignSessions.userId, userId as `user_${string}`), isNull(foreignSessions.goneAt))
        ).orderBy(foreignSessions.foundAt).pipe(Effect.orDie)
        return rows.map((row) => new ForeignSession({ permissionId: row.permissionId, foundAt: row.foundAt }))
      })

      return ForeignSessions.of({ check, list })
    })
  )
}
