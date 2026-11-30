// How an agent's rules read on its screens: its direction, amounts for inputs, and its days (a field's value in
// words is `fieldValueText` in `lib/ruleChanges.ts`).
import type { Direction } from "@bluechip/domain/policies/Trade"
import * as DateTime from "effect/DateTime"

export const DIRECTION_LABELS: Readonly<Record<Direction, string>> = {
  both: "Buy and sell",
  buy: "Buy only",
  sell: "Sell only",
  rebalance: "Rebalance only"
}

/** Which way an agent trades, said of it: on its card, its tag and its rules at a glance. */
export const DIRECTION_WORDS: Readonly<Record<Direction, string>> = {
  both: "Buys and sells",
  buy: "Only buys",
  sell: "Only sells",
  rebalance: "Only rebalances"
}

/** USDC units as dollars, for inputs and meters. */
export const toDollars = (amount: bigint | number): number => Number(amount) / 1_000_000

/** Wei as ether, for inputs. */
export const toEther = (wei: bigint | number): number => Number(wei) / 1e18

// en-GB shortens September to "Sept"; en-US's three-letter months keep every date the same width ("27 Sep").
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short" })

/** A day as the agent screens say it: "21 Feb". */
export const dayLabel = (date: Date | DateTime.Utc): string => {
  const day = date instanceof Date ? date : DateTime.toDateUtc(date)
  return `${day.getDate()} ${monthFormat.format(day)}`
}
