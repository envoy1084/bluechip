// The account's reservation book: the cash a buy spends and the shares a sale sells, promised to an intent while its
// operation is in flight, so trades on two lanes never both spend the same balance (`TradeGuard` would refuse the
// second). What's available is the chain's balance less every other live reservation, decided with the account's row
// locked, so two lanes reserving at once see each other. A reservation lasts until its receipt, its operation is
// dropped, or its time runs out.
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { assetsOf, readBalances } from "@bluechip/chain/funding/Balances"
import type { IntentId, UserId } from "@bluechip/domain/Ids"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import { and, eq, gt, ne, sum } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { getAddress, type Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { accounts } from "../accounts/tables.ts"
import { reservations } from "./tables.ts"

/** What an intent needs held: an asset and how much of it, in its own units. */
export interface Need {
  readonly asset: Asset
  readonly amount: bigint
}

/** Whether the intent's needs are held, or which isn't there. */
export type Reserved =
  | { readonly _tag: "Held" }
  | { readonly _tag: "Short"; readonly asset: Asset; readonly available: bigint }

class Short extends Data.TaggedError("Short")<{ readonly asset: Asset; readonly available: bigint }> {}

/** The account's reservation book. */
export class Reservations extends Context.Service<Reservations, {
  /**
   * Holds `needs` for the intent until `until`, if the account has them beyond what its other live reservations
   * hold; otherwise holds nothing and says what's short. Reserving again replaces the intent's own.
   */
  readonly reserve: (
    intent: { readonly intentId: IntentId; readonly userId: UserId; readonly account: Hex },
    needs: ReadonlyArray<Need>,
    until: DateTime.Utc
  ) => Effect.Effect<Reserved, ChainError>
  /** Lets go of everything the intent holds; nothing when it holds nothing. */
  readonly release: (intentId: IntentId) => Effect.Effect<void>
}>()("@bluechip/server/Reservations") {
  static readonly layer = Layer.effect(
    Reservations,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const events = yield* EventLog
      const assets = assetsOf(chain.deployment)

      const reserve = Effect.fn("Reservations.reserve")(function*(
        intent: { readonly intentId: IntentId; readonly userId: UserId; readonly account: Hex },
        needs: ReadonlyArray<Need>,
        until: DateTime.Utc
      ) {
        yield* Effect.annotateCurrentSpan("intent.id", intent.intentId)
        const address = getAddress(intent.account)
        const onchain = yield* readBalances(chain, [address])
        const held = onchain.balances.get(address) ?? []
        const balanceOf = (asset: Asset) =>
          held[assets.findIndex((candidate) => candidate.symbol === asset)] ?? BigInt(0)
        const now = yield* DateTime.now
        const owner = { userId: intent.userId, account: address as never }

        const reserved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.select({ userId: accounts.userId }).from(accounts)
              .where(eq(accounts.userId, intent.userId as `user_${string}`)).for("update")

            for (const need of needs) {
              const [others] = yield* tx.select({ amount: sum(reservations.amount) }).from(reservations).where(and(
                eq(reservations.userId, intent.userId as `user_${string}`),
                eq(reservations.asset, need.asset),
                ne(reservations.intentId, intent.intentId as `intent_${string}`),
                gt(reservations.until, now)
              ))
              const available = balanceOf(need.asset) - BigInt(others?.amount ?? 0)
              if (need.amount > available) {
                return yield* new Short({ asset: need.asset, available: available < BigInt(0) ? BigInt(0) : available })
              }
            }

            yield* tx.delete(reservations).where(eq(reservations.intentId, intent.intentId as `intent_${string}`))
            for (const need of needs) {
              yield* tx.insert(reservations).values({
                intentId: intent.intentId as `intent_${string}`,
                userId: intent.userId as `user_${string}`,
                asset: need.asset,
                amount: need.amount,
                until,
                createdAt: now
              })
              yield* events.append(tx, {
                _tag: "ReservationHeld",
                intentId: intent.intentId,
                asset: need.asset,
                amount: need.amount
              }, owner)
            }
            return { _tag: "Held" } satisfies Reserved
          })
        ).pipe(
          Effect.catchTag(
            "Short",
            (short): Effect.Effect<Reserved> =>
              Effect.succeed({ _tag: "Short", asset: short.asset, available: short.available })
          ),
          Effect.orDie
        )
        if (reserved._tag === "Held") yield* events.wake
        return reserved
      })

      const release = Effect.fn("Reservations.release")(function*(intentId: IntentId) {
        const released = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const rows = yield* tx.delete(reservations).where(eq(reservations.intentId, intentId as `intent_${string}`))
              .returning()
            for (const row of rows) {
              yield* events.append(tx, {
                _tag: "ReservationReleased",
                intentId,
                asset: row.asset as Asset,
                amount: row.amount
              }, { userId: row.userId as UserId, account: null })
            }
            return rows.length
          })
        ).pipe(Effect.orDie)
        if (released > 0) yield* events.wake
      })

      return Reservations.of({ reserve, release })
    })
  )
}
