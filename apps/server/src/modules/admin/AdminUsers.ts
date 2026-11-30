// Finding a user for the console: by id, by their account's address, or by the start of their display name. Admins
// and support both search; a search opens no one's history, so it is in no one's audit log (opening their audit trail
// is, with its reason: `SupportAccess`).
import { AdminUser } from "@bluechip/domain/api/AdminApi"
import type { Address, UserId } from "@bluechip/domain/Ids"
import { and, desc, eq, ilike, lt, type SQL, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { accounts, users } from "../accounts/tables.ts"

/** Users, as the console finds them. */
export class AdminUsers extends Context.Service<AdminUsers, {
  /**
   * The users `query` finds, newest first: a page of `size` after the page token `before` (the last user's id, which
   * sorts by when they joined).
   */
  readonly search: (query: {
    readonly q?: string | undefined
    readonly size: number
    readonly before?: string | undefined
  }) => Effect.Effect<{ readonly items: ReadonlyArray<AdminUser>; readonly nextPageToken: string | null }>
}>()("@bluechip/server/AdminUsers") {
  static readonly layer = Layer.effect(
    AdminUsers,
    Effect.gen(function*() {
      const db = yield* Database

      const matching = (q: string): SQL | undefined => {
        if (q === "") return undefined
        if (/^user_[0-9a-z]+$/.test(q)) return eq(users.id, q as `user_${string}`)
        if (/^0x[0-9a-fA-F]{40}$/.test(q)) return sql`lower(${accounts.address}) = ${q.toLowerCase()}`
        return ilike(users.displayName, `${q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`)
      }

      const search = Effect.fn("AdminUsers.search")(function*(query: {
        readonly q?: string | undefined
        readonly size: number
        readonly before?: string | undefined
      }) {
        const rows = yield* db.select({
          id: users.id,
          displayName: users.displayName,
          address: accounts.address,
          createdAt: users.createdAt
        }).from(users).leftJoin(accounts, eq(accounts.userId, users.id))
          .where(and(
            matching((query.q ?? "").trim()),
            query.before === undefined ? undefined : lt(users.id, query.before as `user_${string}`)
          ))
          .orderBy(desc(users.id)).limit(query.size + 1).pipe(Effect.orDie)

        const items = rows.slice(0, query.size)
        return {
          items: items.map((row) =>
            new AdminUser({
              id: row.id as UserId,
              displayName: row.displayName,
              address: row.address as Address | null,
              createdAt: row.createdAt
            })
          ),
          nextPageToken: rows.length > query.size ? items[items.length - 1]!.id : null
        }
      })

      return AdminUsers.of({ search })
    })
  )
}
