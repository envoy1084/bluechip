/**
 * The catalog's rules as `StandardRules` runs them: each rule's kind, the body the owner signs for it (each field
 * big-endian at its own width, values in USD × 1e18, one entry per agent asset in the agent's order for the rules about
 * each stock, amounts in each token's decimals on the chain), and a sentence for each error it reverts with. The rules an agent keeps are packed one after another
 * (`[kind][length][body]`) into its configuration's rule set. A new rule is a library in `contracts/src/rules/standard/`, a case
 * in `StandardRules`, a domain policy and one entry here.
 *
 * @since 0.0.0
 */
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { cashReserve } from "@bluechip/domain/policies/CashReserve"
import { fairPrice, pausedCollar } from "@bluechip/domain/policies/FairPrice"
import { configOf, type PolicyType } from "@bluechip/domain/policies/Policy"
import { band, OVERSHOOT_BPS, PROGRESS_BPS, rebalance } from "@bluechip/domain/policies/Rebalance"
import { SLIPPAGE_WINDOW_SECONDS, slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { stockCap } from "@bluechip/domain/policies/StockCap"
import { stopLossFloor } from "@bluechip/domain/policies/StopLossFloor"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { unitLimits } from "@bluechip/domain/policies/UnitLimits"
import type * as Schema from "effect/Schema"
import { concat, encodePacked, type Hex, size } from "viem"
import type { Deployment } from "../Deployment.ts"
import { toRaw } from "../Units.ts"

/**
 * The configuration of `policy` in `spec`; throws when the spec doesn't carry it, which `checkSpec` rules out for the
 * policies a binding reads.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const required = <S extends Schema.Top>(spec: AgentSpec, policy: PolicyType<string, S>): S["Type"] => {
  const config = configOf(spec.policies, policy)
  if (config === undefined) throw new Error(`the spec has no ${policy.id} policy`)
  return config
}

/**
 * The app's USDC (6 decimals) to USD × 1e18, the unit every value rule reads, whatever the cash token's decimals.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const USDC_TO_USD18 = BigInt(1e12)

/**
 * The app's price (USD × 1e8 per share) to USD × 1e18 per whole token.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const PRICE_TO_USD18 = BigInt(1e10)

/**
 * No limit, for a stock a unit limit doesn't name: the most a limit can be.
 */
const UNLIMITED = (BigInt(1) << BigInt(128)) - BigInt(1)

/**
 * A rule policy: its kind in `StandardRules`, its body from the spec for an agent whose assets are `assets` (rules
 * about each stock list one value per asset, in that order) on `deployment`, and what each of its errors means
 * (`stock`: the stock's name, when the error names one).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface RuleBinding {
  readonly policy: PolicyId
  readonly kind: number
  readonly body: (spec: AgentSpec, assets: ReadonlyArray<StockSymbol>, deployment: Deployment) => Hex
  readonly errors: Readonly<Record<string, (stock: string) => string>>
}

const u16 = (value: number): Hex => encodePacked(["uint16"], [value])
const u128 = (value: bigint): Hex => encodePacked(["uint128"], [value])

/**
 * Every rule, in the order `StandardRules` runs them (its kinds).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const RULES: ReadonlyArray<RuleBinding> = [
  {
    policy: "tradeSize",
    kind: 1,
    body: (spec) => {
      const { maxPerTrade, minPerTrade } = required(spec, tradeSize)
      return concat([u128(minPerTrade * USDC_TO_USD18), u128(maxPerTrade * USDC_TO_USD18)])
    },
    errors: {
      TooSmall: () => "Smaller than the smallest trade it makes. A buy counts the shares it gets, after fees.",
      OverTradeSize: (stock) => `More ${stock} at once than it trades on its own.`
    }
  },
  {
    policy: "fairPrice",
    kind: 2,
    body: (spec) => {
      const config = required(spec, fairPrice)
      return concat([u16(config.collarBps), u16(pausedCollar(config))])
    },
    errors: { UnfairPrice: () => "Too far from Chainlink's price." }
  },
  {
    policy: "stockCap",
    kind: 3,
    body: (spec) => u16(required(spec, stockCap).maxBps),
    errors: { OverStockCap: (stock) => `Would put too much of your money in ${stock}.` }
  },
  {
    policy: "cashReserve",
    kind: 4,
    body: (spec) => u16(required(spec, cashReserve).minBps),
    errors: { UnderCashReserve: () => "Would leave too little in cash." }
  },
  {
    policy: "stopLossFloor",
    kind: 5,
    body: (spec, assets) => {
      const { floors } = required(spec, stopLossFloor)
      // One per asset: a stock without a floor (0) is never sold.
      return concat(
        assets.map((symbol) =>
          u128((floors.find((floor) => floor.symbol === symbol)?.price ?? BigInt(0)) * PRICE_TO_USD18)
        )
      )
    },
    errors: { AboveFloor: (stock) => `Would sell ${stock} above the floor you set.` }
  },
  {
    policy: "rebalance",
    kind: 6,
    body: (spec, assets) => {
      const config = required(spec, rebalance)
      const weight = (asset: string) => config.targets.find((target) => target.asset === asset)?.weight ?? 0
      return concat([
        u16(weight("USDC")),
        u16(band(config)),
        u16(OVERSHOOT_BPS),
        u16(PROGRESS_BPS),
        u16(required(spec, fairPrice).collarBps),
        ...assets.map((symbol) => u16(weight(symbol)))
      ])
    },
    errors: {
      NotNeeded: () => "Your mix is already on target.",
      WrongWay: (stock) => `Would move ${stock} away from its target.`,
      Overshoots: (stock) => `Would push ${stock} past its target.`,
      NoProgress: () => "Wouldn't bring your mix closer to its target.",
      LosesValue: () => "Would lose too much value to prices."
    }
  },
  {
    policy: "slippageBudget",
    kind: 7,
    body: (spec) =>
      concat([
        u128(required(spec, slippageBudget).budgetUsdc * USDC_TO_USD18),
        encodePacked(["uint32"], [SLIPPAGE_WINDOW_SECONDS])
      ]),
    errors: { OverSlippageBudget: () => "Would lose more to prices than this week's loss limit allows." }
  },
  {
    policy: "unitLimits",
    kind: 8,
    body: (spec, assets, deployment) => {
      const { limits } = required(spec, unitLimits)
      // The guard counts each token's own units: a limit in shares, rounded down so it never allows more.
      const units = (symbol: StockSymbol, limit: bigint | undefined) =>
        u128(limit === undefined ? UNLIMITED : toRaw(deployment, symbol, limit, "down"))
      const of = (symbol: StockSymbol) => limits.find((limit) => limit.symbol === symbol)
      return concat([
        ...assets.map((symbol) => units(symbol, of(symbol)?.perOperation)),
        ...assets.map((symbol) => units(symbol, of(symbol)?.perDay))
      ])
    },
    errors: {
      OverOperationUnits: (stock) => `More ${stock} shares at once than its share limit.`,
      OverDailyUnits: (stock) => `More ${stock} shares today than its share limit.`
    }
  }
]

/**
 * The rules `spec` keeps for an agent whose assets are `assets` on `deployment`, packed as `StandardRules` reads them: per rule its kind (1 byte), its body's length (2) and
 * its body.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const packRules = (spec: AgentSpec, assets: ReadonlyArray<StockSymbol>, deployment: Deployment): Hex =>
  concat(
    RULES.filter((binding) => spec.policies.some((entry) => entry.id === binding.policy)).map((binding) => {
      const body = binding.body(spec, assets, deployment)
      return concat([encodePacked(["uint8", "uint16"], [binding.kind, size(body)]), body])
    })
  )
