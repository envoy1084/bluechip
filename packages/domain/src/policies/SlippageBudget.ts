/**
 * The `slippageBudget` policy, the weekly loss limit: the most an agent may lose to prices (fills against Chainlink's
 * price) over seven days, in dollars. `StandardRules` keeps the agent's ledger, which decays linearly over the week, so
 * the limit frees up gradually instead of all at once, and a renewal of the agent keeps what it lost.
 *
 * It is the one rule that bounds loss across trades, so `TradeGuard` requires it for an aggregator (whose routes it
 * can't read) and accepts it as the bound on an agent's sales when every stock it sells has a price. A dollar limit,
 * not a share of the portfolio: it needs no valuation of stocks the agent doesn't trade, and it doesn't grow with money
 * the agent doesn't manage.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Usdc } from "../market/Units.ts"
import { dollars, formatCents, formatDollars } from "./Format.ts"
import * as Policy from "./Policy.ts"
import { trade } from "./Trade.ts"
import { tradeSize } from "./TradeSize.ts"

/**
 * The budget in USDC units per seven days.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const SlippageBudgetConfig = Schema.Struct({ budgetUsdc: Usdc })

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type SlippageBudgetConfig = typeof SlippageBudgetConfig.Type

/**
 * Seven days, in seconds: the window the budget covers.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SLIPPAGE_WINDOW_SECONDS = 7 * 24 * 60 * 60

/**
 * The smallest budget bluechip accepts: $1.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MIN_SLIPPAGE_BUDGET = dollars(1)

/**
 * What the ledger holds as of `now` (Unix seconds), from what it recorded at `updatedAt`: `used − used × elapsed /
 * 7 days`, rounded up as the contract does.
 *
 * **Example** (Half a week later)
 *
 * ```ts import.meta.vitest
 * import { slippageUsed } from "@bluechip/domain/policies/SlippageBudget"
 * import { Usdc } from "@bluechip/domain/market/Units"
 *
 * slippageUsed({ used: Usdc.make(2_000_000n), updatedAt: 0 }, 302_400) // => 1000000n
 * ```
 *
 * @stability unstable
 * @category slippage
 * @since 0.0.0
 */
export const slippageUsed = (ledger: { readonly used: Usdc; readonly updatedAt: number }, now: number): Usdc => {
  const elapsed = BigInt(Math.max(0, now - ledger.updatedAt))
  const window = BigInt(SLIPPAGE_WINDOW_SECONDS)
  if (elapsed >= window) return Usdc.make(BigInt(0))

  const remaining = ledger.used * (window - elapsed)
  return Usdc.make((remaining + window - BigInt(1)) / window)
}

/**
 * What the agent may move in a week, the base of its budget: its daily budget, or for an agent that only sells (no
 * daily budget) its largest trade, seven times.
 *
 * @stability unstable
 * @category slippage
 * @since 0.0.0
 */
export const weeklyVolume = (policies: Policy.Entries): bigint => {
  const perDay = Policy.configOf(policies, trade)?.dailyBudget ?? BigInt(0)
  const perTrade = Policy.configOf(policies, tradeSize)?.maxPerTrade ?? BigInt(0)
  return (perDay > perTrade ? perDay : perTrade) * BigInt(7)
}

/**
 * The budget bluechip proposes: 1% of a week of the agent's trading (`weeklyVolume`), in whole cents, at least $1.
 *
 * **Example** (A $250 a day budget)
 *
 * ```ts import.meta.vitest
 * import { proposedBudget } from "@bluechip/domain/policies/SlippageBudget"
 *
 * proposedBudget([{
 *   id: "trade",
 *   config: { stocks: ["NVDA"], held: [], direction: "buy", dailyBudget: 250_000_000n, tradeWhilePaused: false }
 * }])
 * // => 17500000n
 * ```
 *
 * @stability unstable
 * @category slippage
 * @since 0.0.0
 */
export const proposedBudget = (policies: Policy.Entries): Usdc => {
  const cent = BigInt(10_000)
  const proposed = weeklyVolume(policies) / BigInt(100) / cent * cent
  return Usdc.make(proposed > MIN_SLIPPAGE_BUDGET ? proposed : MIN_SLIPPAGE_BUDGET)
}

/**
 * @stability unstable
 * @category policies
 * @since 0.0.0
 */
export const slippageBudget = Policy.make({
  id: "slippageBudget",
  kind: "rule",
  title: "Weekly loss limit",
  summary: "The most it may lose to prices in a week, in dollars.",
  aliases: ["slippage budget", "weekly slippage", "loss limit", "weekly loss"],
  examples: ["Don't lose more than $20 a week to bad fills"],
  config: SlippageBudgetConfig,
  fields: {
    budgetUsdc: new Policy.Field({
      label: "Weekly loss limit",
      unit: "usd",
      min: Number(MIN_SLIPPAGE_BUDGET),
      sliderMax: Number(dollars(200)),
      step: Number(dollars(1)),
      choices: [10, 25, 50].map((amount) => Number(dollars(amount)))
    })
  },
  required: false,
  hidden: false,
  defaults: { budgetUsdc: Usdc.make(dollars(15)) },
  validate: (config, policies) => {
    const most = weeklyVolume(policies)
    return config.budgetUsdc > most && most > BigInt(0)
      ? [{ field: "budgetUsdc", message: `At most ${formatDollars(most)}, a week of its trading.` }]
      : []
  },
  describe: (config) => ({
    can: [],
    never: [`Lose more than ${formatCents(config.budgetUsdc)} to prices in a week`]
  }),
  compare: (before, after) => Policy.compareNumbers(before.budgetUsdc, after.budgetUsdc, "lower")
})
