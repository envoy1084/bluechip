import { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { IntentId, UserId } from "@bluechip/domain/Ids"
import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Database } from "../../platform/db/Database.ts"
import { transfers } from "../funding/tables.ts"
import { toTransfer } from "../funding/Transfers.ts"
import { intents } from "../intents/tables.ts"
import { trades } from "../trading/tables.ts"
import { toTrade } from "../trading/TradeLedger.ts"
import { activityItems } from "./tables.ts"

const PERIOD_DAYS = { "7d": 7, "30d": 30 } as const

/** What the account did: its trades, deposits and withdrawals, in one timeline, from the activity projection. */
export class Activity extends Context.Service<Activity, {
  /** The user's trades, deposits and withdrawals, newest first, by kind and period, a page at a time. */
  readonly list: (userId: UserId, query: {
    readonly kind?: "all" | "trades" | "cash"
    readonly period?: "7d" | "30d" | "all"
    readonly pageSize?: number
    readonly pageToken?: string
  }) => Effect.Effect<{ readonly items: ReadonlyArray<ActivityItem>; readonly nextPageToken: string | null }>
}>()("@bluechip/server/Activity") {
  static readonly layer = Layer.effect(
    Activity,
    Effect.gen(function*() {
      const db = yield* Database

      const list = Effect.fn("Activity.list")(function*(
        userId: UserId,
        query: {
          readonly kind?: "all" | "trades" | "cash"
          readonly period?: "7d" | "30d" | "all"
          readonly pageSize?: number
          readonly pageToken?: string
        }
      ) {
        const size = query.pageSize ?? 20
        const kind = query.kind ?? "all"
        const period = query.period ?? "all"
        const since = period === "all"
          ? undefined
          : DateTime.subtract(yield* DateTime.now, { days: PERIOD_DAYS[period] })

        // Page tokens are the last item's time and event id, so a page never repeats or skips one while new ones
        // arrive.
        const [millis, eventId] = query.pageToken?.split(".") ?? []
        const at = DateTime.make(Number(millis))
        const after = Option.isSome(at) && eventId !== undefined ? { at: at.value, eventId } : undefined

        const items = yield* db.select().from(activityItems).where(and(
          eq(activityItems.userId, userId as `user_${string}`),
          kind === "all" ?
            undefined :
            kind === "trades" ?
            eq(activityItems.kind, "trade") :
            inArray(activityItems.kind, ["withdrawal", "deposit"]),
          since === undefined ? undefined : gte(activityItems.at, since),
          after === undefined ? undefined : or(
            lt(activityItems.at, after.at),
            and(eq(activityItems.at, after.at), lt(activityItems.eventId, after.eventId))
          )
        )).orderBy(desc(activityItems.at), desc(activityItems.eventId)).limit(size + 1).pipe(Effect.orDie)
        const page = items.slice(0, size)

        // What each item points at, read in three queries.
        const tradeIds = page.flatMap((item) => item.kind === "trade" ? [item.refId as `trade_${string}`] : [])
        const transferIds = page.flatMap((item) =>
          item.kind === "withdrawal" ? [item.refId as `transfer_${string}`] : []
        )
        const tradeRows = tradeIds.length === 0
          ? []
          : yield* db.select().from(trades).where(inArray(trades.id, tradeIds)).pipe(Effect.orDie)
        const intentRows = tradeIds.length === 0 ?
          [] :
          yield* db.select({ id: intents.id, tradeId: intents.tradeId }).from(intents)
            .where(inArray(intents.tradeId, tradeIds)).pipe(Effect.orDie)
        const transferRows = transferIds.length === 0
          ? []
          : yield* db.select().from(transfers).where(inArray(transfers.id, transferIds)).pipe(Effect.orDie)
        // A deposit shows once booked: one the ledger didn't take (a sale's proceeds) has no transfer.
        const depositHashes = page.flatMap((item) => item.kind === "deposit" ? [item.refId] : [])
        const depositRows = depositHashes.length === 0 ?
          [] :
          yield* db.select().from(transfers).where(and(
            eq(transfers.userId, userId as `user_${string}`),
            eq(transfers.kind, "deposit"),
            inArray(sql`lower(${transfers.txHash})`, depositHashes)
          )).pipe(Effect.orDie)

        const last = page.at(-1)
        return {
          items: page.flatMap((item): Array<ActivityItem> => {
            if (item.kind === "trade") {
              const row = tradeRows.find((candidate) => candidate.id === item.refId)
              if (row === undefined) return []
              // A switch's buy isn't its intent's trade (the sale is), yet filled with it for that intent.
              const intentId = intentRows.find((intent) => intent.tradeId === row.id)?.id ??
                (row.status === "filled" ? row.intentId : null)
              return [ActivityItem.cases.Trade.make({ trade: toTrade(row), intentId: intentId as IntentId | null })]
            }
            const row = item.kind === "deposit" ?
              depositRows.find((candidate) => candidate.txHash?.toLowerCase() === item.refId) :
              transferRows.find((candidate) => candidate.id === item.refId)
            return row === undefined ? [] : [ActivityItem.cases.Withdrawal.make({ transfer: toTransfer(row) })]
          }),
          nextPageToken: items.length > size ? `${DateTime.toEpochMillis(last!.at)}.${last!.eventId}` : null
        }
      })

      return Activity.of({ list })
    })
  )
}
