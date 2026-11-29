/**
 * An agent's `TradePolicy` configuration from its spec: what the owner signs (`abi.encode(TradeConfig.Init)`, version
 * 1) and the words the policy packs it into, which fix the data contract it's stored in. The agent's stocks, each with
 * its USDC pool; the hop pools when it trades along paths (WETH and cbBTC, against USDC and against its stocks); and
 * its venues, 0x's with the Settler 0x routes through now. Byte for byte the same as `contracts/src/lib/TradeConfig.sol`,
 * which `contracts/test/encodings.json` checks.
 *
 * @since 0.0.0
 */
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { type Direction, trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { venues } from "@bluechip/domain/policies/Venues"
import {
  type Address,
  concat,
  encodeAbiParameters,
  type Hex,
  hexToBigInt,
  keccak256,
  numberToHex,
  zeroAddress
} from "viem"
import type { Deployment } from "../Deployment.ts"
import { configPointer } from "./ConfigStore.ts"
import { required } from "./Rules.ts"

/**
 * The only layout this version of the policy reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const TRADE_CONFIG_VERSION = 1

/**
 * The most approve-and-swap pairs one operation of an agent may make: a trade split across four routes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_PAIRS = 4

/**
 * `TradePolicy`'s venue kinds, and a Slipstream venue's shape bits.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const VENUE_KINDS = { slipstream: 0, kyber: 1, zeroEx: 2 } as const

/**
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SHAPES = { single: 1, path: 2 } as const

/**
 * The mode `TradePolicy` and `TradeGuard` read for a direction.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const modeOf = (direction: Direction): number => ({ buy: 0, sell: 1, both: 2, rebalance: 3 })[direction]

/**
 * The policy's configuration as the owner signs it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface TradeInit {
  readonly version: number
  readonly settings: {
    readonly mode: number
    readonly maxPairs: number
    readonly maxUsdcIn: bigint
    readonly dailyBudget: bigint
  }
  readonly agent: Hex
  readonly stocks: ReadonlyArray<Address>
  readonly pools: ReadonlyArray<{ readonly tokenA: Address; readonly tokenB: Address; readonly tickSpacing: number }>
  readonly venues: ReadonlyArray<
    { readonly kind: number; readonly shapes: number; readonly target: Address; readonly settler: Address }
  >
}

/**
 * `spec`'s trade configuration on `deployment` for the agent `agent` (`agentKey`).
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const tradeInit = (deployment: Deployment, spec: AgentSpec, agent: Hex): TradeInit => {
  const { dailyBudget, direction, stocks } = required(spec, trade)
  const listed = required(spec, venues).venues
  const picked = stocks.flatMap((symbol) => deployment.stocks.filter((stock) => stock.symbol === symbol))
  const paths = listed.includes("paths")
  const { cbBtc, weth } = deployment.hopTokens

  const pools: Array<TradeInit["pools"][number]> = picked.flatMap((stock) =>
    stock.pool === null ? [] : [{ tokenA: deployment.usdc, tokenB: stock.token, tickSpacing: stock.pool.tickSpacing }]
  )
  if (paths) {
    pools.push(
      { tokenA: deployment.usdc, tokenB: weth.token, tickSpacing: weth.usdcPool.tickSpacing },
      { tokenA: deployment.usdc, tokenB: cbBtc.token, tickSpacing: cbBtc.usdcPool.tickSpacing }
    )
    for (const stock of picked) {
      if (stock.hops.weth !== null) {
        pools.push({ tokenA: stock.token, tokenB: weth.token, tickSpacing: stock.hops.weth.tickSpacing })
      }
      if (stock.hops.cbBtc !== null) {
        pools.push({ tokenA: stock.token, tokenB: cbBtc.token, tickSpacing: stock.hops.cbBtc.tickSpacing })
      }
    }
  }

  const shapes = (listed.includes("single") ? SHAPES.single : 0) | (paths ? SHAPES.path : 0)
  const kinds: Array<TradeInit["venues"][number]> = []
  if (shapes !== 0) {
    kinds.push({ kind: VENUE_KINDS.slipstream, shapes, target: deployment.exchange.router, settler: zeroAddress })
  }
  if (listed.includes("kyber") && deployment.aggregators.kyber !== null) {
    kinds.push({
      kind: VENUE_KINDS.kyber,
      shapes: 0,
      target: deployment.aggregators.kyber.router,
      settler: zeroAddress
    })
  }
  if (listed.includes("zeroEx") && deployment.aggregators.zeroEx !== null) {
    const { allowanceHolder, settler } = deployment.aggregators.zeroEx
    kinds.push({ kind: VENUE_KINDS.zeroEx, shapes: 0, target: allowanceHolder, settler })
  }

  return {
    version: TRADE_CONFIG_VERSION,
    settings: {
      mode: modeOf(direction),
      maxPairs: MAX_PAIRS,
      maxUsdcIn: required(spec, tradeSize).maxPerTrade,
      dailyBudget
    },
    agent,
    stocks: picked.map((stock) => stock.token),
    pools,
    venues: kinds
  }
}

/**
 * `TradeConfig.Init`'s ABI, as the owner signs it.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const TRADE_INIT_ABI = [{
  type: "tuple",
  components: [
    { type: "uint8", name: "version" },
    {
      type: "tuple",
      name: "settings",
      components: [
        { type: "uint8", name: "mode" },
        { type: "uint8", name: "maxPairs" },
        { type: "uint128", name: "maxUsdcIn" },
        { type: "uint128", name: "dailyBudget" }
      ]
    },
    { type: "bytes32", name: "agent" },
    { type: "address[]", name: "stocks" },
    {
      type: "tuple[]",
      name: "pools",
      components: [
        { type: "address", name: "tokenA" },
        { type: "address", name: "tokenB" },
        { type: "int24", name: "tickSpacing" }
      ]
    },
    {
      type: "tuple[]",
      name: "venues",
      components: [
        { type: "uint8", name: "kind" },
        { type: "uint8", name: "shapes" },
        { type: "address", name: "target" },
        { type: "address", name: "settler" }
      ]
    }
  ]
}] as const

/**
 * `abi.encode(TradeConfig.Init)`: the session's configuration of the policy.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodeTradeInit = (init: TradeInit): Hex =>
  encodeAbiParameters(TRADE_INIT_ABI, [{
    ...init,
    stocks: [...init.stocks],
    pools: [...init.pools],
    venues: [...init.venues]
  }])

/**
 * A pool's key, as `TradeConfig.poolKey`: the high 128 bits of `keccak256(abi.encode(token0, token1, tickSpacing))`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const poolKey = (tokenA: Address, tokenB: Address, tickSpacing: number): bigint => {
  const [token0, token1] = hexToBigInt(tokenA) < hexToBigInt(tokenB) ? [tokenA, tokenB] : [tokenB, tokenA]
  const hash = keccak256(
    encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "int24" }], [token0, token1, tickSpacing])
  )
  return hexToBigInt(hash) >> BigInt(128)
}

const word = (value: bigint): Hex => numberToHex(value, { size: 32 })

/**
 * The words the policy stores `init` as: the head (version, mode, most pairs, the three counts, the two USDC limits),
 * the agent, one word per stock, two pool keys per word, then a word per venue (and a 0x venue's Settler).
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const packTradeConfig = (init: TradeInit): Hex => {
  const venueWords = init.venues.reduce((words, venue) => words + (venue.kind === VENUE_KINDS.zeroEx ? 2 : 1), 0)
  const poolWords = Math.ceil(init.pools.length / 2)
  const head = BigInt(init.version) |
    BigInt(init.settings.mode) << BigInt(8) |
    BigInt(init.settings.maxPairs) << BigInt(16) |
    BigInt(init.stocks.length) << BigInt(24) |
    BigInt(poolWords) << BigInt(32) |
    BigInt(venueWords) << BigInt(40) |
    init.settings.maxUsdcIn << BigInt(48) |
    init.settings.dailyBudget << BigInt(48 + 104)

  const keys = init.pools.map((pool) => poolKey(pool.tokenA, pool.tokenB, pool.tickSpacing))
  const poolWordValues = Array.from(
    { length: poolWords },
    (_, index) => keys[2 * index]! | (keys[2 * index + 1] ?? BigInt(0)) << BigInt(128)
  )

  return concat([
    word(head),
    init.agent,
    ...init.stocks.map((stock) => word(hexToBigInt(stock))),
    ...poolWordValues.map(word),
    ...init.venues.flatMap((venue) => {
      const listed = word(
        hexToBigInt(venue.target) | BigInt(venue.kind) << BigInt(160) | BigInt(venue.shapes) << BigInt(168)
      )
      return venue.kind === VENUE_KINDS.zeroEx ? [listed, word(hexToBigInt(venue.settler))] : [listed]
    })
  ])
}

/**
 * Where the policy on `deployment` stores `init`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const tradeConfigPointer = (deployment: Deployment, init: TradeInit): Address =>
  configPointer(deployment.policies.tradePolicy, packTradeConfig(init))
