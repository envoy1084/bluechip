// The account's reservation book: the cash a buy spends, the shares a sale sells and the cash a withdrawal sends,
// promised to an operation while it is in flight, so operations on two lanes never both spend the same balance
// (`TradeGuard` would refuse the second). An agent's operation holds under its first intent; one you signed (your
// trades, a withdrawal) under its signing request. What's available is the chain's balance less every other live
// reservation, decided with the account's row locked, so two lanes reserving at once see each other. A reservation
// lasts until its receipt, its operation is dropped, or its time runs out.
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { assetsOf, readBalances } from "@bluechip/chain/funding/Balances"
import type { IntentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import { and, eq, gt, isNull, ne, or, sum } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { getAddress, type Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { count, ReservationsHeld } from "../../platform/telemetry/Metrics.ts"
import { accounts } from "../accounts/tables.ts"
import { reservations } from "./tables.ts"

/** What an operation needs held: an asset and how much of it, in its own units. */
export interface Need {
  readonly asset: Asset
  readonly amount: bigint
}

/** Whose reservation it is: an agent's operation (its first intent) or one you signed (its signing request). */
export type Holder = IntentId | SigningRequestId

/** Whether the needs are held, or which isn't there. */
export type Reserved =
  | { readonly _tag: "Held" }
  | { readonly _tag: "Short"; readonly asset: Asset; readonly available: bigint }

class Short extends Data.TaggedError("Short")<{ readonly asset: Asset; readonly available: bigint }> {}

const isIntent = (holder: Holder): holder is IntentId => holder.startsWith("intent_")

/** The account's reservation book. */
export class Reservations extends Context.Service<Reservations, {
  /**
   * Holds `needs` for `holder` until `until`, if the account has them beyond what its other live reservations hold;
   * otherwise holds nothing and says what's short. Reserving again replaces the holder's own. `force` holds them
   * whatever else is held: an operation you signed goes out anyway, and the hold keeps the agents' lanes off it.
   */
  readonly reserve: (
    reservation: { readonly holder: Holder; readonly userId: UserId; readonly account: Hex },
    needs: ReadonlyArray<Need>,
    until: DateTime.Utc,
    options?: { readonly force?: boolean | undefined }
  ) => Effect.Effect<Reserved, ChainError>
  /** Lets go of everything the holder holds; nothing when it holds nothing. */
  readonly release: (holder: Holder) => Effect.Effect<void>
}>()("@bluechip/server/Reservations") {
  static readonly layer = Layer.effect(
    Reservations,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const events = yield* EventLog
      const assets = assetsOf(chain.deployment)

      const holderIs = (holder: Holder) =>
        isIntent(holder) ?
          eq(reservations.intentId, holder as `intent_${string}`) :
          eq(reservations.signingRequestId, holder as `signing_${string}`)
      const holderNot = (holder: Holder) =>
        isIntent(holder) ?
          or(isNull(reservations.intentId), ne(reservations.intentId, holder as `intent_${string}`)) :
          or(isNull(reservations.signingRequestId), ne(reservations.signingRequestId, holder as `signing_${string}`))
      const heldBy = (holder: Holder) =>
        isIntent(holder) ?
          { intentId: holder as `intent_${string}` } :
          { signingRequestId: holder as `signing_${string}` }

      const reserve = Effect.fn("Reservations.reserve")(function*(
        reservation: { readonly holder: Holder; readonly userId: UserId; readonly account: Hex },
        needs: ReadonlyArray<Need>,
        until: DateTime.Utc,
        options: { readonly force?: boolean | undefined } = {}
      ) {
        const { holder } = reservation
        yield* Effect.annotateCurrentSpan("user.id", reservation.userId)
        if (isIntent(holder)) yield* Effect.annotateCurrentSpan("intent.id", holder)
        const address = getAddress(reservation.account)
        const now = yield* DateTime.now
        const owner = { userId: reservation.userId, account: address as never }

        const reserved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.select({ userId: accounts.userId }).from(accounts)
              .where(eq(accounts.userId, reservation.userId as `user_${string}`)).for("update")
            // Read under the lock: another lane's operation landing and letting go of its hold before it would leave
            // a balance without what it spent, and no hold for it either.
            const onchain = yield* readBalances(chain, [address])
            const held = onchain.balances.get(address) ?? []
            const balanceOf = (asset: Asset) =>
              held[assets.findIndex((candidate) => candidate.symbol === asset)] ?? BigInt(0)

            for (const need of options.force === true ? [] : needs) {
              const [others] = yield* tx.select({ amount: sum(reservations.amount) }).from(reservations).where(and(
                eq(reservations.userId, reservation.userId as `user_${string}`),
                eq(reservations.asset, need.asset),
                holderNot(holder),
                gt(reservations.until, now)
              ))
              const available = balanceOf(need.asset) - BigInt(others?.amount ?? 0)
              if (need.amount > available) {
                return yield* new Short({ asset: need.asset, available: available < BigInt(0) ? BigInt(0) : available })
              }
            }

            yield* tx.delete(reservations).where(holderIs(holder))
            for (const need of needs) {
              yield* tx.insert(reservations).values({
                ...heldBy(holder),
                userId: reservation.userId as `user_${string}`,
                asset: need.asset,
                amount: need.amount,
                until,
                createdAt: now
              })
              yield* events.append(tx, {
                _tag: "ReservationHeld",
                ...heldBy(holder) as { readonly intentId: IntentId } | { readonly signingRequestId: SigningRequestId },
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
          Effect.catch((error) => error._tag === "ChainError" ? Effect.fail(error) : Effect.die(error))
        )
        yield* count(ReservationsHeld, {
          holder: isIntent(holder) ? "agent" : "owner",
          outcome: reserved._tag === "Held" ? "held" : "short"
        })
        if (reserved._tag === "Held") yield* events.wake
        return reserved
      })

      const release = Effect.fn("Reservations.release")(function*(holder: Holder) {
        const released = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const rows = yield* tx.delete(reservations).where(holderIs(holder)).returning()
            for (const row of rows) {
              yield* events.append(tx, {
                _tag: "ReservationReleased",
                ...heldBy(holder) as { readonly intentId: IntentId } | { readonly signingRequestId: SigningRequestId },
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
