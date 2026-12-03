// An agent's rules at a glance, the same wherever its rules are shown (building it, its review, its page, a draft or a
// change in chat): its stocks, which way it trades, its three numbers, then only what those don't already say.
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { policyOf } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { type Direction, trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { isNoTradeLimit, tradesPerDay } from "@bluechip/domain/policies/TradesPerDay"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"

/** Which way an agent trades, in a word or two: "Buys and sells". */
export const DIRECTION_WORDS: Readonly<Record<Direction, string>> = {
  both: "Buys and sells",
  buy: "Only buys",
  sell: "Only sells"
}

// Said by the numbers and stock chips above the list, or (gas) kept out of the way: its budget is sized for it.
const SHOWN_ELSEWHERE: ReadonlyArray<PolicyId> = ["trade", "tradeSize", "tradesPerDay", "gasBudget"]
// What a rule allows already says what it doesn't: "Trade through Aerodrome" needs no "never anywhere else".
const SAID_BY_ITS_ALLOWANCE: ReadonlyArray<PolicyId> = ["venues"]
// True of every agent, so never one agent's line.
const EVERY_AGENT = ["Send money out of your account", "Trade stocks you didn't pick", "Change its own rules"]

// Budgets are whole dollars: "$250", not "$250.00".
const dollars = (units: bigint) => formatMoney(usdcDollars(units)).replace(/\.00$/u, "")

/** One line of an agent's rules: what it may do, or a limit it never passes. */
export interface GlanceRule {
  readonly kind: "can" | "never"
  readonly text: string
}

/** What the glance shows of `spec`. */
export interface SpecGlance {
  readonly stocks: ReadonlyArray<StockSymbol>
  /** `null` without a trade policy. */
  readonly direction: string | null
  readonly stats: ReadonlyArray<{ readonly label: string; readonly value: string }>
  readonly rules: ReadonlyArray<GlanceRule>
}

/**
 * `spec` at a glance: its stocks, which way it trades, what it may spend a day and at once and its trades a day, then
 * its other rules, what each lets it do first and the limits after, each said once.
 */
export const specGlance = (spec: AgentSpec, nameOf: (symbol: StockSymbol) => string): SpecGlance => {
  const trading = configOf(spec.policies, trade)
  const size = configOf(spec.policies, tradeSize)
  const perDay = configOf(spec.policies, tradesPerDay)

  const described = spec.policies
    .filter((entry) => !SHOWN_ELSEWHERE.includes(entry.id))
    .map((entry) => ({
      id: entry.id,
      ...policyOf(entry.id).describe(entry.config as never, { policies: spec.policies, name: nameOf })
    }))
  const can = described.flatMap((rule) => rule.can.map((text): GlanceRule => ({ kind: "can", text })))
  const never = described
    .filter((rule) => !SAID_BY_ITS_ALLOWANCE.includes(rule.id))
    .flatMap((rule) => rule.never)
    .filter((line) => !EVERY_AGENT.includes(line))
    .map((line): GlanceRule => ({ kind: "never", text: `Never ${line.charAt(0).toLowerCase()}${line.slice(1)}` }))

  return {
    stocks: trading?.stocks ?? [],
    direction: trading === undefined ? null : DIRECTION_WORDS[trading.direction],
    stats: [
      {
        label: "A day",
        value: trading === undefined || trading.dailyBudget === BigInt(0) ? "No buys" : dollars(trading.dailyBudget)
      },
      { label: "At once", value: size === undefined ? "Any" : dollars(size.maxPerTrade) },
      {
        label: "Trades a day",
        value: perDay === undefined || isNoTradeLimit(perDay) ? "No limit" : String(perDay.count)
      }
    ],
    rules: [...can, ...never]
  }
}
