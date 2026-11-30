/**
 * The catalog's rules as `TradeGuard` runs them, compiled into the guard: each rule's kind, its configuration from the
 * spec (`abi.encode` of the rule library's `Config`, as the owner signs it) and the bytes the guard packs it into, and a
 * sentence for each error it reverts with. A new rule is a library in `contracts/src/rules/`, a domain policy and one
 * entry here.
 *
 * @since 0.0.0
 */
import type { AgentSpec, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { cashReserve } from "@bluechip/domain/policies/CashReserve"
import { fairPrice, pausedCollar } from "@bluechip/domain/policies/FairPrice"
import { configOf, type PolicyType } from "@bluechip/domain/policies/Policy"
import { band, OVERSHOOT_BPS, PROGRESS_BPS, rebalance } from "@bluechip/domain/policies/Rebalance"
import { SLIPPAGE_WINDOW_SECONDS, slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { stockCap } from "@bluechip/domain/policies/StockCap"
import { stopLossFloor } from "@bluechip/domain/policies/StopLossFloor"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import type * as Schema from "effect/Schema"
import { concat, decodeAbiParameters, encodeAbiParameters, encodePacked, type Hex } from "viem"
import type { Stock } from "../Deployment.ts"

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
 * A rule as the guard's `Init` lists it: its kind and `abi.encode` of its library's `Config`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CompiledRule {
  readonly kind: number
  readonly config: Hex
}

/**
 * Each kind's `Config`, as its library declares it.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const RULE_CONFIGS: Readonly<Record<number, ReadonlyArray<{ readonly type: string; readonly name: string }>>> = {
  1: [{ type: "uint64", name: "minTrade" }, { type: "uint64", name: "maxTrade" }],
  2: [{ type: "uint16", name: "collarBps" }, { type: "uint16", name: "pausedCollarBps" }],
  3: [{ type: "uint16", name: "maxBps" }],
  4: [{ type: "uint16", name: "minBps" }],
  5: [{ type: "uint64[]", name: "floors" }],
  6: [
    { type: "uint16", name: "cashTargetBps" },
    { type: "uint16[]", name: "targetBps" },
    { type: "uint16", name: "bandBps" },
    { type: "uint16", name: "overshootBps" },
    { type: "uint16", name: "progressBps" },
    { type: "uint16", name: "collarBps" }
  ],
  7: [{ type: "uint64", name: "budgetUsdc" }, { type: "uint32", name: "window" }]
}

/**
 * The bytes the guard packs a rule's configuration into, after its kind: each field at its own width, in its
 * `Config`'s order, but a Rebalancer's targets last (one per market).
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const ruleBody = (rule: CompiledRule): Hex => {
  const components = RULE_CONFIGS[rule.kind]
  if (components === undefined) throw new Error(`no rule of kind ${rule.kind}`)
  const [value] = decodeAbiParameters([{ type: "tuple", components }] as never, rule.config) as unknown as [
    Readonly<Record<string, number | bigint | ReadonlyArray<number | bigint>>>
  ]
  const field = (type: string, name: string): ReadonlyArray<Hex> => {
    const item = value[name]!
    const width = type.replace("[]", "")
    return Array.isArray(item)
      ? item.map((entry) => encodePacked([width], [entry]))
      : [encodePacked([width], [item as never])]
  }
  const scalars = components.filter((component) => !component.type.endsWith("[]"))
  const lists = components.filter((component) => component.type.endsWith("[]"))
  return concat([...scalars, ...lists].flatMap((component) => field(component.type, component.name)))
}

/**
 * A rule policy: its kind in `GuardConfig`, its compilation from the spec (rules about each stock list one value per
 * market, in the guard's market order), and what each of its errors means (`stock`: the stock's name, when the error
 * names one).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface RuleBinding {
  readonly policy: PolicyId
  readonly kind: number
  readonly compile: (spec: AgentSpec, markets: ReadonlyArray<Stock>) => CompiledRule
  readonly errors: Readonly<Record<string, (stock: string) => string>>
}

const rule = (kind: number, value: object): CompiledRule => ({
  kind,
  config: encodeAbiParameters([{ type: "tuple", components: RULE_CONFIGS[kind]! }] as never, [value] as never)
})

/**
 * Every rule, in the order `TradeGuard` runs them (the catalog's), with `GuardConfig`'s kinds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const RULES: ReadonlyArray<RuleBinding> = [
  {
    policy: "tradeSize",
    kind: 1,
    compile: (spec) => {
      const { maxPerTrade, minPerTrade } = required(spec, tradeSize)
      return rule(1, { minTrade: minPerTrade, maxTrade: maxPerTrade })
    },
    errors: {
      TooSmall: () => "Smaller than the smallest trade it makes.",
      OverTradeSize: () => "Bigger than the largest trade it makes on its own."
    }
  },
  {
    policy: "fairPrice",
    kind: 2,
    compile: (spec) => {
      const config = required(spec, fairPrice)
      return rule(2, { collarBps: config.collarBps, pausedCollarBps: pausedCollar(config) })
    },
    errors: { UnfairPrice: () => "Too far from Chainlink's price." }
  },
  {
    policy: "stockCap",
    kind: 3,
    compile: (spec) => rule(3, { maxBps: required(spec, stockCap).maxBps }),
    errors: { OverStockCap: (stock) => `Would put too much of your money in ${stock}.` }
  },
  {
    policy: "cashReserve",
    kind: 4,
    compile: (spec) => rule(4, { minBps: required(spec, cashReserve).minBps }),
    errors: { UnderCashReserve: () => "Would leave too little in cash." }
  },
  {
    policy: "stopLossFloor",
    kind: 5,
    compile: (spec, markets) => {
      const { floors } = required(spec, stopLossFloor)
      // One per market: a stock without a floor (0) is never sold.
      return rule(5, {
        floors: markets.map((stock) => floors.find((floor) => floor.symbol === stock.symbol)?.price ?? BigInt(0))
      })
    },
    errors: { AboveFloor: (stock) => `Would sell ${stock} above the floor you set.` }
  },
  {
    policy: "rebalance",
    kind: 6,
    compile: (spec, markets) => {
      const config = required(spec, rebalance)
      const weight = (asset: string) => config.targets.find((target) => target.asset === asset)?.weight ?? 0
      return rule(6, {
        cashTargetBps: weight("USDC"),
        targetBps: markets.map((stock) => weight(stock.symbol)),
        bandBps: band(config),
        overshootBps: OVERSHOOT_BPS,
        progressBps: PROGRESS_BPS,
        collarBps: required(spec, fairPrice).collarBps
      })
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
    compile: (spec) =>
      rule(7, { budgetUsdc: required(spec, slippageBudget).budgetUsdc, window: SLIPPAGE_WINDOW_SECONDS }),
    errors: { OverSlippageBudget: () => "Would lose more to prices than this week's budget allows." }
  }
]
