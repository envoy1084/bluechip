/**
 * The `trade` policy: what an agent may trade at all, the core of the configuration `TradeGuard` keeps on every
 * operation: the stocks it trades and those it only holds, its direction, the cash it may spend a day, and whether it
 * trades while markets are closed. An agent that may sell needs a rule bounding what its sales give away, as the guard
 * refuses to configure one without: a weekly loss limit when every stock it sells has a price, share limits otherwise.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { isPriced, StockSymbol } from "../market/Market.ts"
import { Usdc } from "../market/Units.ts"
import { dollars, formatDollars, listNames } from "./Format.ts"
import * as Policy from "./Policy.ts"

/**
 * Which way an agent trades: only buys, only sells, or both (a rebalancer trades both ways, toward its target mix).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Direction = Schema.Literals(["buy", "sell", "both"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Direction = typeof Direction.Type

/**
 * The stocks it trades, those it only holds (valued with the portfolio, never traded), the direction, the USDC it may
 * put into buys per UTC day (0 for an agent that only sells), and whether it trades while markets are closed (prices
 * paused: weekends and holidays).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const TradeConfig = Schema.Struct({
  stocks: Schema.Array(StockSymbol),
  held: Schema.Array(StockSymbol),
  direction: Direction,
  dailyBudget: Usdc,
  tradeWhilePaused: Schema.Boolean
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type TradeConfig = typeof TradeConfig.Type

/**
 * The most stocks an agent may trade and hold together: `TradeGuard` reads at most 32.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_STOCKS = 32

/**
 * Whether an agent trading `direction` may switch one of its stocks for another in one operation (through USDC):
 * only one that both buys and sells.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const allowsSwitch = (direction: Direction): boolean => direction === "both"

/**
 * One UTC day, in seconds: the period of the daily budget and of the trade count.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const DAY_SECONDS = 24 * 60 * 60

/**
 * @stability unstable
 * @category policies
 * @since 0.0.0
 */
export const trade = Policy.make({
  id: "trade",
  kind: "trade",
  title: "Stocks and direction",
  summary: "What it trades and holds, which way, how much a day, and whether it trades while markets are closed.",
  aliases: ["stocks", "direction", "daily budget", "spending limit", "allowance", "weekend trading", "closed markets"],
  examples: [
    "Only trade Nvidia and Apple",
    "Let it buy up to $200 a day",
    "It should only sell",
    "Don't trade on weekends"
  ],
  config: TradeConfig,
  fields: {
    stocks: new Policy.Field({ label: "Can trade", unit: "stocks" }),
    held: new Policy.Field({ label: "Holds only", unit: "stocks" }),
    direction: new Policy.Field({ label: "What it does", unit: "direction" }),
    dailyBudget: new Policy.Field({
      label: "Most a day",
      unit: "usd",
      min: 0,
      sliderMax: Number(dollars(2000)),
      step: Number(dollars(10)),
      choices: [100, 250, 1000].map((amount) => Number(dollars(amount)))
    }),
    tradeWhilePaused: new Policy.Field({ label: "Trades while markets are closed", unit: "toggle" })
  },
  required: true,
  hidden: false,
  defaults: {
    stocks: [],
    held: [],
    direction: "both",
    dailyBudget: Usdc.make(dollars(250)),
    tradeWhilePaused: false
  },
  validate: (config, policies) => {
    const problems: Array<Policy.FieldProblem> = []
    if (config.stocks.length === 0) problems.push({ field: "stocks", message: "Pick at least one stock." })
    if (new Set(config.stocks).size !== config.stocks.length) {
      problems.push({ field: "stocks", message: "Each stock can be picked once." })
    }
    if (new Set(config.held).size !== config.held.length || config.held.some((s) => config.stocks.includes(s))) {
      problems.push({ field: "held", message: "Each stock can be picked once." })
    }
    if (config.stocks.length + config.held.length > MAX_STOCKS) {
      problems.push({ field: "held", message: `It can hold at most ${MAX_STOCKS} stocks.` })
    }
    if (config.direction === "sell" && config.dailyBudget > BigInt(0)) {
      problems.push({ field: "dailyBudget", message: "An agent that only sells never spends." })
    }
    if (config.direction !== "sell" && config.dailyBudget === BigInt(0)) {
      problems.push({ field: "dailyBudget", message: "Give it an amount a day to buy with." })
    }
    // A sale brings cash in, so the cash limits never count it: a rule must bound what sales give away.
    const has = (id: string) => policies.some((entry) => entry.id === id)
    if (config.direction !== "buy") {
      const unpriced = config.stocks.filter((symbol) => !isPriced(symbol))
      if (unpriced.length > 0 && !has("unitLimits")) {
        problems.push({
          field: "direction",
          message: "An agent that sells a stock without a price needs share limits."
        })
      } else if (unpriced.length === 0 && !has("slippageBudget") && !has("unitLimits")) {
        problems.push({ field: "direction", message: "An agent that sells needs a weekly loss limit." })
      }
    }
    return problems
  },
  describe: (config, context) => {
    const stocks = listNames(config.stocks.map(context.name))
    // A target mix makes an agent that buys and sells trade only back toward it.
    const rebalances = config.direction === "both" && context.policies.some((entry) => entry.id === "rebalance")
    const trade = rebalances ? `Trade ${stocks}, only to move you back to your target mix` : {
      buy: `Buy ${stocks}`,
      sell: `Sell ${stocks}`,
      both: `Buy and sell ${stocks}`
    }[config.direction]
    return {
      can: [
        trade,
        ...(config.dailyBudget > BigInt(0) ? [`Spend up to ${formatDollars(config.dailyBudget)} a day`] : []),
        ...(config.tradeWhilePaused ? ["Trade while markets are closed"] : [])
      ],
      never: [
        "Send money out of your account",
        "Trade stocks you didn't pick",
        ...(config.held.length > 0 ? [`Trade ${listNames(config.held.map(context.name))}`] : []),
        ...(config.tradeWhilePaused ? [] : ["Trade while markets are closed"])
      ]
    }
  },
  compare: (before, after) =>
    Policy.combine([
      after.stocks.some((symbol) => !before.stocks.includes(symbol)) ?
        "looser" :
        before.stocks.some((symbol) => !after.stocks.includes(symbol)) ?
        "tighter" :
        "same",
      // Only buying or only selling narrows "both"; any other change of direction lets the agent do something new.
      before.direction === after.direction ? "same" : before.direction === "both" ? "tighter" : "looser",
      Policy.compareNumbers(before.dailyBudget, after.dailyBudget, "lower"),
      Policy.compareNumbers(Number(before.tradeWhilePaused), Number(after.tradeWhilePaused), "lower")
    ])
})
