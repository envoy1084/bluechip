/**
 * An agent's `TradeGuard` configuration from its spec: what the owner signs (`abi.encode(GuardConfig.Init)`, version
 * 1) and the compact bytes the guard packs it into, which fix the data contract it's stored in. Every stock of the
 * network is a market, in ascending token order (a market's position is its index for floors and targets); the agent's
 * stocks are the tradable ones; the scope follows its rules (`scopeOf`). Byte for byte the same as
 * `contracts/src/lib/GuardConfig.sol`, which `contracts/test/encodings.json` checks.
 *
 * @since 0.0.0
 */
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { fairPrice } from "@bluechip/domain/policies/FairPrice"
import { scopeOf } from "@bluechip/domain/policies/Scope"
import { trade } from "@bluechip/domain/policies/Trade"
import { venues } from "@bluechip/domain/policies/Venues"
import { type Address, concat, encodeAbiParameters, encodePacked, type Hex, hexToBigInt } from "viem"
import type { Deployment, Stock } from "../Deployment.ts"
import { configPointer } from "./ConfigStore.ts"
import { type CompiledRule, required, ruleBody, RULES } from "./Rules.ts"
import { modeOf } from "./TradeConfig.ts"

/**
 * The only layout this version of the guard reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GUARD_CONFIG_VERSION = 1

/**
 * How old Chainlink's price may be while the market trades (a day and two hours: a feed updates at least daily), and
 * while it's paused (a weekend and a Monday morning).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PRICE_AGES = { liveAge: 26 * 60 * 60, pausedAge: 80 * 60 * 60 } as const

/**
 * The guard's configuration as the owner signs it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface GuardInit {
  readonly version: number
  readonly mode: number
  readonly scope: 0 | 1
  readonly prices: { readonly tradeWhilePaused: boolean; readonly liveAge: number; readonly pausedAge: number }
  readonly markets: ReadonlyArray<{ readonly token: Address; readonly feed: Address; readonly tradable: boolean }>
  readonly rules: ReadonlyArray<CompiledRule>
  readonly opaqueSpenders: ReadonlyArray<Address>
  readonly agent: Hex
}

/**
 * The network's stocks in the guard's market order: ascending by token address.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const marketsOf = (deployment: Deployment): ReadonlyArray<Stock> =>
  [...deployment.stocks].sort((a, b) => {
    const left = hexToBigInt(a.token)
    const right = hexToBigInt(b.token)
    return left < right ? -1 : left > right ? 1 : 0
  })

/**
 * `spec`'s guard configuration on `deployment` for the agent `agent` (`agentKey`).
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const guardInit = (deployment: Deployment, spec: AgentSpec, agent: Hex): GuardInit => {
  const { direction, stocks } = required(spec, trade)
  const listed = required(spec, venues).venues
  const markets = marketsOf(deployment)
  const opaqueSpenders: Array<Address> = []
  if (listed.includes("kyber") && deployment.aggregators.kyber !== null) {
    opaqueSpenders.push(deployment.aggregators.kyber.router)
  }
  if (listed.includes("zeroEx") && deployment.aggregators.zeroEx !== null) {
    opaqueSpenders.push(deployment.aggregators.zeroEx.allowanceHolder)
  }

  return {
    version: GUARD_CONFIG_VERSION,
    mode: modeOf(direction),
    scope: scopeOf(spec.policies) === "traded" ? 0 : 1,
    prices: { tradeWhilePaused: required(spec, fairPrice).tradeWhilePaused, ...PRICE_AGES },
    markets: markets.map((stock) => ({
      token: stock.token,
      feed: stock.feed,
      tradable: (stocks as ReadonlyArray<string>).includes(stock.symbol)
    })),
    rules: RULES.filter((binding) => spec.policies.some((entry) => entry.id === binding.policy)).map((binding) =>
      binding.compile(spec, markets)
    ),
    opaqueSpenders,
    agent
  }
}

/**
 * `GuardConfig.Init`'s ABI, as the owner signs it.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const GUARD_INIT_ABI = [{
  type: "tuple",
  components: [
    { type: "uint8", name: "version" },
    { type: "uint8", name: "mode" },
    { type: "uint8", name: "scope" },
    {
      type: "tuple",
      name: "prices",
      components: [
        { type: "bool", name: "tradeWhilePaused" },
        { type: "uint32", name: "liveAge" },
        { type: "uint32", name: "pausedAge" }
      ]
    },
    {
      type: "tuple[]",
      name: "markets",
      components: [
        { type: "address", name: "token" },
        { type: "address", name: "feed" },
        { type: "bool", name: "tradable" }
      ]
    },
    {
      type: "tuple[]",
      name: "rules",
      components: [{ type: "uint8", name: "kind" }, { type: "bytes", name: "config" }]
    },
    { type: "address[]", name: "opaqueSpenders" },
    { type: "bytes32", name: "agent" }
  ]
}] as const

/**
 * `abi.encode(GuardConfig.Init)`: the session's configuration of the guard.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodeGuardInit = (init: GuardInit): Hex =>
  encodeAbiParameters(GUARD_INIT_ABI, [{
    ...init,
    rules: [...init.rules],
    markets: [...init.markets],
    opaqueSpenders: [...init.opaqueSpenders]
  }])

/**
 * The bytes the guard stores `init` as: a 50-byte header (version, mode, scope, flags, the two price ages, the market
 * and rule counts, the tradable mask, the agent), 40 bytes per market (token, feed), then each rule's kind and body.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const packGuardConfig = (init: GuardInit): Hex => {
  // Bit `i` for market `i`, as an unsigned number: at most 32 markets.
  const tradable = init.markets.reduce((mask, market, index) => market.tradable ? mask + 2 ** index : mask, 0)
  return concat([
    encodePacked(
      ["uint8", "uint8", "uint8", "uint8", "uint32", "uint32", "uint8", "uint8", "uint32", "bytes32"],
      [
        init.version,
        init.mode,
        init.scope,
        init.prices.tradeWhilePaused ? 1 : 0,
        init.prices.liveAge,
        init.prices.pausedAge,
        init.markets.length,
        init.rules.length,
        tradable,
        init.agent
      ]
    ),
    ...init.markets.map((market) => encodePacked(["address", "address"], [market.token, market.feed])),
    ...init.rules.map((compiled) => concat([encodePacked(["uint8"], [compiled.kind]), ruleBody(compiled)]))
  ])
}

/**
 * Where the guard on `deployment` stores `init`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const guardConfigPointer = (deployment: Deployment, init: GuardInit): Address =>
  configPointer(deployment.policies.tradeGuard, packGuardConfig(init))
