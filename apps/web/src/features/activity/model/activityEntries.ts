// The activity list's entries: what the activity API lists (trades, deposits, withdrawals) and, among the trades, the
// ones that haven't gone out (waiting, or blocked by a rule, a limit or a switch), newest first, then by day.
import type { ActivityItem, ActivityKind, ActivityPeriod } from "@bluechip/domain/activity/Activity"
import { describeDecision, describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import * as DateTime from "effect/DateTime"
import { activityAt, activityId } from "../../../lib/activityText.ts"
import { switchedText } from "../../../lib/switchWords.ts"
import { nothingDone } from "../../../lib/tradeOutcome.ts"

export type ActivityEntry =
  | { readonly _tag: "Item"; readonly item: ActivityItem }
  | { readonly _tag: "Unsent"; readonly intent: Intent }

const PERIOD_DAYS: Readonly<Record<Exclude<typeof ActivityPeriod.Type, "all">, number>> = { "7d": 7, "30d": 30 }

/** When an entry happened. */
export const entryAt = (entry: ActivityEntry): DateTime.Utc =>
  entry._tag === "Item" ? activityAt(entry.item) : entry.intent.createdAt

/** An entry's id, unique across trades, transfers and intents. */
export const entryId = (entry: ActivityEntry): string =>
  entry._tag === "Item" ? activityId(entry.item) : entry.intent.id

/**
 * The list's entries, newest first: `items` as listed, with the trades that haven't gone out (`unsent`) for the same
 * kind and period. While older pages are still to load (`complete: false`), only those newer than the last item loaded
 * join, so a later page never lands above them.
 */
export const activityEntries = (
  items: ReadonlyArray<ActivityItem>,
  unsent: ReadonlyArray<Intent>,
  options: {
    readonly kind: typeof ActivityKind.Type
    readonly period: typeof ActivityPeriod.Type
    readonly complete: boolean
    readonly now: Date
  }
): ReadonlyArray<ActivityEntry> => {
  const since = options.period === "all" ? -Infinity : options.now.getTime() - PERIOD_DAYS[options.period] * 86_400_000
  const oldest = items.at(-1)
  const floor = options.complete || oldest === undefined ? since : DateTime.toEpochMillis(activityAt(oldest))
  const joining = options.kind === "cash" ?
    [] :
    unsent.filter((intent) => DateTime.toEpochMillis(intent.createdAt) >= Math.max(since, floor))

  const entries: Array<ActivityEntry> = [
    ...items.map((item): ActivityEntry => ({ _tag: "Item", item })),
    ...joining.map((intent): ActivityEntry => ({ _tag: "Unsent", intent }))
  ]
  return entries.sort((a, b) => DateTime.toEpochMillis(entryAt(b)) - DateTime.toEpochMillis(entryAt(a)))
}

/**
 * How a trade that hasn't gone out reads: its trade ("Buy $120.00 of Microsoft", "Switch 0.5 shares of Apple to
 * Nvidia") and the line under it: that nothing moved once blocked, and by what when a rule or a switch did it (a wait
 * and a limit have notes of their own).
 */
export const unsentText = (
  intent: Pick<Intent, "leg" | "status" | "decision">,
  nameOf: (symbol: StockSymbol) => string
): { readonly title: string; readonly detail: string | null } => {
  const title = describeLeg(intent.leg, nameOf)
  if (intent.status !== "blocked") return { title, detail: null }

  const moved = nothingDone(intent.leg.side)
  const decision = intent.decision
  if (decision?._tag === "Refused") return { title, detail: `${describeDecision(decision)} ${moved}` }
  if (decision?._tag === "Switched") return { title, detail: `${switchedText(decision)} ${moved}` }
  return { title, detail: moved }
}
