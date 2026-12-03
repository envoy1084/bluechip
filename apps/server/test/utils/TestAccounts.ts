// Users with an account at an address of the test's choosing (an agent's, from `TestAgents`) or a new random one, their
// intents, and what the chain watch recorded about them: what tests of the chain's facts and the trade pipeline
// arrange and read back.
import type { Payer } from "@bluechip/domain/gas/Gas"
import type { IntentId, UserId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { asc, eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import { randomBytes } from "node:crypto"
import { typeid } from "typeid-js"
import { getAddress, type Hex } from "viem"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { accounts, users } from "../../src/modules/accounts/tables.ts"
import { chainEvents, chainWatchCursors } from "../../src/modules/chainwatch/tables.ts"
import { intents } from "../../src/modules/intents/tables.ts"
import { userOperations } from "../../src/modules/sending/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"

/** Test users with accounts. */
export class TestAccounts extends Context.Service<TestAccounts, {
  /**
   * A new user whose account is at `address` (a new random one by default), made at `createdAt` (now by default, as a
   * runner whose clock runs ahead would write a later one).
   */
  readonly make: (
    address?: Hex | undefined,
    createdAt?: DateTime.Utc | undefined
  ) => Effect.Effect<{ readonly userId: UserId; readonly address: Hex }>
  /**
   * An operation of the user's that landed, paid by `payer` as decided when it was sent: what recording its gas
   * reads (`GasPolicy.record`, `billed`).
   */
  readonly operation: (userId: UserId, payer: Payer) => Effect.Effect<{ readonly hash: Hex }>
  /** An intent of the user's to buy $1 of NVDA, for what holds an intent (its reservations, its route). */
  readonly intent: (userId: UserId) => Effect.Effect<IntentId>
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
        make: Effect.fnUntraced(function*(address?: Hex | undefined, createdAt?: DateTime.Utc | undefined) {
          const userId = typeid("user").toString() as `user_${string}`
          const at = getAddress(address ?? privateKeyToAddress(generatePrivateKey()))
          const now = createdAt ?? (yield* DateTime.now)
          yield* db.insert(users).values({ id: userId, createdAt: now }).pipe(Effect.orDie)
          yield* db.insert(accounts).values({ userId, address: at, createdAt: now }).pipe(Effect.orDie)
          return { userId: userId as UserId, address: at as Hex }
        }),
        operation: Effect.fnUntraced(function*(userId: UserId, payer: Payer) {
          const [account] = yield* db.select().from(accounts).where(eq(accounts.userId, userId as `user_${string}`))
            .pipe(Effect.orDie)
          const hash = `0x${randomBytes(32).toString("hex")}` as Hex
          const now = yield* DateTime.now
          yield* db.insert(userOperations).values({
            hash,
            userId: userId as `user_${string}`,
            account: account!.address,
            lane: null,
            nonce: BigInt(0),
            kind: "trade",
            payer,
            maxUsd: 1,
            status: "included",
            createdAt: now,
            sentAt: now,
            endedAt: now
          }).pipe(Effect.orDie)
          return { hash }
        }),
        intent: Effect.fnUntraced(function*(userId: UserId) {
          const id = typeid("intent").toString() as `intent_${string}`
          const now = yield* DateTime.now
          yield* db.insert(intents).values({
            id,
            userId: userId as `user_${string}`,
            source: "owner",
            executor: "owner",
            dedupeKey: id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(1_000_000n) } },
            reason: "A test's",
            status: "proposed",
            createdAt: now,
            updatedAt: now
          }).pipe(Effect.orDie)
          return id as IntentId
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
