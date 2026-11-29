// Users with an account at an address of the test's choosing (an agent's, from `TestAgents`) or a new random one, and
// what the chain watch recorded about them: what tests of the chain's facts arrange and read back.
import type { UserId } from "@bluechip/domain/Ids"
import { asc, eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { typeid } from "typeid-js"
import { getAddress, type Hex } from "viem"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { accounts, users } from "../../src/modules/accounts/tables.ts"
import { chainEvents, chainWatchCursors } from "../../src/modules/chainwatch/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"

/** Test users with accounts. */
export class TestAccounts extends Context.Service<TestAccounts, {
  /** A new user whose account is at `address` (a new random one by default). */
  readonly make: (address?: Hex | undefined) => Effect.Effect<{ readonly userId: UserId; readonly address: Hex }>
  /** Waits until a chain watch session started after `since` has subscribed (its cursors are moved at the start). */
  readonly awaitWatch: (since: DateTime.Utc) => Effect.Effect<void>
  /** The chain's facts about the user, oldest block first. */
  readonly factsOf: (userId: UserId) => Effect.Effect<ReadonlyArray<typeof chainEvents.$inferSelect>>
}>()("@bluechip/server/test/TestAccounts") {
  static readonly layer = Layer.effect(
    TestAccounts,
    Effect.gen(function*() {
      const db = yield* Database
      return TestAccounts.of({
        make: Effect.fnUntraced(function*(address?: Hex | undefined) {
          const userId = typeid("user").toString() as `user_${string}`
          const at = getAddress(address ?? privateKeyToAddress(generatePrivateKey()))
          const now = yield* DateTime.now
          yield* db.insert(users).values({ id: userId, createdAt: now }).pipe(Effect.orDie)
          yield* db.insert(accounts).values({ userId, address: at, createdAt: now }).pipe(Effect.orDie)
          return { userId: userId as UserId, address: at as Hex }
        }),
        awaitWatch: (since) =>
          db.select({ updatedAt: chainWatchCursors.updatedAt }).from(chainWatchCursors).pipe(
            Effect.orDie,
            Effect.repeat({
              until: (rows) => rows.some((row) => DateTime.isGreaterThanOrEqualTo(row.updatedAt, since)),
              schedule: Schedule.spaced("50 millis")
            }),
            Effect.asVoid
          ),
        factsOf: (userId) =>
          db.select().from(chainEvents).where(eq(chainEvents.userId, userId as `user_${string}`))
            .orderBy(asc(chainEvents.blockNumber), asc(chainEvents.logIndex)).pipe(Effect.orDie)
      })
    })
  )
}
