/**
 * An agent's `TradeGuard` configuration from its spec, the one the guard reads in both of its session's slots: what the
 * owner signs (`abi.encode(AgentConfig.Init)`) and the compact bytes `AgentConfigs` stores it as, which fix the data
 * contract it lives in. The agent picks its stocks and venues from the network's catalog by index; its rules are one
 * `StandardRules` set. Byte for byte the same as `contracts/src/core/libraries/AgentConfig.sol`, which
 * `contracts/test/encodings.json` checks.
 *
 * @since 0.0.0
 */
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { isPriced } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { LIVE_PRICE_SECONDS, PAUSED_PRICE_SECONDS } from "@bluechip/domain/policies/FairPrice"
import { scopeOf } from "@bluechip/domain/policies/Scope"
import { type Direction, trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { venues as venuesPolicy } from "@bluechip/domain/policies/Venues"
import { type Address, concat, encodeAbiParameters, encodePacked, type Hex, size, zeroAddress } from "viem"
import { type Contracts, type Deployment, type SessionContracts, sessionContracts } from "../Deployment.ts"
import { toRaw } from "../Units.ts"
import { assetIndex, catalogInit, catalogOf, venueIndex } from "./CatalogConfig.ts"
import { configPointer } from "./ConfigStore.ts"
import { packRules, required } from "./Rules.ts"

/**
 * The only layout this version of the guard reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AGENT_CONFIG_VERSION = 0xa3

/**
 * The most legs (setup calls and a venue's call) bluechip lets one operation carry: the most the guard reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_LEGS = 8

/**
 * How old Chainlink's price may be while the market trades, and while it's paused.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PRICE_AGES = { liveAge: LIVE_PRICE_SECONDS, pausedAge: PAUSED_PRICE_SECONDS } as const

/**
 * Each direction's mode in the configuration.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const modeOf = (direction: Direction): number => ({ buy: 0, sell: 1, both: 2 })[direction]

/**
 * An agent as its sessions name it onchain: its key (`agentKey`), which every session of the agent shares, and its
 * lane, the last two bytes of its operations' nonce key, which the guard holds it to.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface SessionAgent {
  readonly key: Hex
  readonly lane: number
}

/**
 * Where an agent moving from an earlier release kept its ledgers: that release's guard and hook, and which of its rule
 * sets fills which of the new ones. The guard carries them over when the session's execution slot is configured.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface AgentCarry {
  readonly fromGuard: Address
  readonly fromHook: Address
  readonly ruleSets: ReadonlyArray<{ readonly from: Address; readonly to: Address }>
}

/**
 * A new agent's carry: nothing to carry.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const NO_CARRY: AgentCarry = { fromGuard: zeroAddress, fromHook: zeroAddress, ruleSets: [] }

/**
 * The configuration as the owner signs it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface AgentInit {
  readonly version: number
  readonly agent: Hex
  readonly lane: number
  readonly hook: Address
  readonly catalog: Address
  readonly mode: number
  readonly scope: 0 | 1
  readonly prices: { readonly tradeWhilePaused: boolean; readonly liveAge: number; readonly pausedAge: number }
  readonly maxLegs: number
  readonly assets: ReadonlyArray<number>
  readonly tradable: bigint
  readonly venues: ReadonlyArray<number>
  readonly maxCashIn: bigint
  readonly dailyCash: bigint
  readonly ruleSets: ReadonlyArray<{ readonly ruleSet: Address; readonly rules: Hex }>
  readonly carry: AgentCarry
}

/**
 * The stocks the guard reads for an agent, in the catalog's order: the ones it trades and holds, or (when a rule
 * judges the whole portfolio) every priced stock the catalog lists.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const agentAssets = (deployment: Deployment, spec: AgentSpec): ReadonlyArray<StockSymbol> => {
  const { held, stocks } = required(spec, trade)
  const listed = catalogInit(deployment).assets.map((asset) => asset.symbol)
  return scopeOf(spec.policies) === "portfolio"
    ? listed.filter(isPriced)
    : listed.filter((symbol) => stocks.includes(symbol) || held.includes(symbol))
}

/**
 * `spec`'s configuration on `deployment` for `agent` (its key and lane), for the guard of `contracts` (the deployment's
 * current ones unless a session locked earlier says otherwise). When the session moved its agent from an earlier
 * release (`contracts.movedFrom`), it carries that release's ledgers over: today's cash, and its rules' ledgers into
 * the new rule set.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const agentInit = (
  deployment: Deployment,
  spec: AgentSpec,
  agent: SessionAgent,
  contracts: SessionContracts = sessionContracts(deployment)
): AgentInit => {
  const config = required(spec, trade)
  const catalog = catalogInit(deployment)
  const assets = agentAssets(deployment, spec)
  const rules = packRules(spec, assets, deployment)
  const venues = required(spec, venuesPolicy).venues.flatMap((venue) => {
    const index = venueIndex(catalog, venue)
    return index === null ? [] : [index]
  })

  return {
    version: AGENT_CONFIG_VERSION,
    agent: agent.key,
    lane: agent.lane,
    hook: contracts.sessionHook,
    catalog: catalogOf(deployment),
    mode: modeOf(config.direction),
    scope: scopeOf(spec.policies) === "traded" ? 0 : 1,
    prices: { tradeWhilePaused: config.tradeWhilePaused, ...PRICE_AGES },
    maxLegs: MAX_LEGS,
    assets: assets.map((symbol) => assetIndex(catalog, symbol)!),
    // Bit `i` for the agent's `i`th asset: at most 64 assets.
    tradable: assets.reduce(
      (mask, symbol, index) => config.stocks.includes(symbol) ? mask | BigInt(1) << BigInt(index) : mask,
      BigInt(0)
    ),
    venues: [...venues].sort((a, b) => a - b),
    // The guard measures cash in the token's own units: limits rounded down, so they never allow more.
    maxCashIn: toRaw(deployment, "USDC", required(spec, tradeSize).maxPerTrade, "down"),
    dailyCash: toRaw(deployment, "USDC", config.dailyBudget, "down"),
    ruleSets: size(rules) === 0 ? [] : [{ ruleSet: contracts.standardRules, rules }],
    carry: contracts.movedFrom === undefined ? NO_CARRY : {
      fromGuard: contracts.movedFrom.tradeGuard,
      fromHook: contracts.movedFrom.sessionHook,
      ruleSets: size(rules) === 0 ? [] : [{ from: contracts.movedFrom.standardRules, to: contracts.standardRules }]
    }
  }
}

/**
 * `AgentConfig.Init`'s ABI, as the owner signs it.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const AGENT_INIT_ABI = [{
  type: "tuple",
  components: [
    { type: "uint8", name: "version" },
    { type: "bytes32", name: "agent" },
    { type: "uint16", name: "lane" },
    { type: "address", name: "hook" },
    { type: "address", name: "catalog" },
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
    { type: "uint8", name: "maxLegs" },
    { type: "uint16[]", name: "assets" },
    { type: "uint64", name: "tradable" },
    { type: "uint8[]", name: "venues" },
    { type: "uint128", name: "maxCashIn" },
    { type: "uint128", name: "dailyCash" },
    {
      type: "tuple[]",
      name: "ruleSets",
      components: [{ type: "address", name: "ruleSet" }, { type: "bytes", name: "rules" }]
    },
    {
      type: "tuple",
      name: "carry",
      components: [
        { type: "address", name: "fromGuard" },
        { type: "address", name: "fromHook" },
        {
          type: "tuple[]",
          name: "ruleSets",
          components: [{ type: "address", name: "from" }, { type: "address", name: "to" }]
        }
      ]
    }
  ]
}] as const

/**
 * `abi.encode(AgentConfig.Init)`: the session's configuration of the guard, in both its slots.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodeAgentInit = (init: AgentInit): Hex =>
  encodeAbiParameters(AGENT_INIT_ABI, [{
    ...init,
    assets: [...init.assets],
    venues: [...init.venues],
    ruleSets: [...init.ruleSets],
    carry: { ...init.carry, ruleSets: [...init.carry.ruleSets] }
  }])

/**
 * The bytes `AgentConfigs` stores `init` as (`AgentConfig.pack`): the bindings (version, the agent, its lane, the
 * hook), then the terms (the catalog, mode, scope, flags, the two price ages, the most legs, the three counts, the
 * tradable mask, the cash limits), two bytes per asset index and one per venue index, then each rule set's address, its
 * rules' length and its rules. The carry is never packed.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const packAgentConfig = (init: AgentInit): Hex =>
  concat([
    encodePacked(
      ["uint8", "bytes32", "uint16", "address", "address"],
      [init.version, init.agent, init.lane, init.hook, init.catalog]
    ),
    encodePacked(
      ["uint8", "uint8", "uint8", "uint32", "uint32", "uint8", "uint8", "uint8", "uint8"],
      [
        init.mode,
        init.scope,
        init.prices.tradeWhilePaused ? 1 : 0,
        init.prices.liveAge,
        init.prices.pausedAge,
        init.maxLegs,
        init.assets.length,
        init.venues.length,
        init.ruleSets.length
      ]
    ),
    encodePacked(["uint64", "uint128", "uint128"], [init.tradable, init.maxCashIn, init.dailyCash]),
    ...init.assets.map((index) => encodePacked(["uint16"], [index])),
    ...init.venues.map((index) => encodePacked(["uint8"], [index])),
    ...init.ruleSets.map((set) =>
      concat([encodePacked(["address", "uint16"], [set.ruleSet, size(set.rules)]), set.rules])
    )
  ])

/**
 * Where the `AgentConfigs` of `contracts` stores `init`, which the guard of the same version points its slots at.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const agentConfigPointer = (contracts: Contracts, init: AgentInit): Address =>
  configPointer(contracts.agentConfigs, packAgentConfig(init))
