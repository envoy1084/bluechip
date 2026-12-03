/**
 * A network's catalog, built from its deployment: USDC as cash, every stock on its Chainlink feed or price source with
 * US equity hours, in the deployment's order, each token with its decimals on the chain, the venues it has (Aerodrome's router over every pool it lists, KyberSwap, 0x), and its fee schedule. What
 * `Catalogs.publish` takes (`abi.encode(Catalog.Init)`), the bytes it stores (`Catalog.pack`), and so the catalog's
 * address, which follows from them. Byte for byte the same as `contracts/src/core/libraries/Catalog.sol`, which
 * `contracts/test/encodings.json` checks.
 *
 * @since 0.0.0
 */
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { isPriced } from "@bluechip/domain/market/Market"
import type { Venue } from "@bluechip/domain/policies/Venues"
import {
  type Address,
  concat,
  encodeAbiParameters,
  encodePacked,
  type Hex,
  hexToBigInt,
  keccak256,
  numberToHex,
  size,
  zeroAddress
} from "viem"
import { currentContracts, type Deployment, type Stock } from "../Deployment.ts"
import { configPointer } from "./ConfigStore.ts"

/**
 * The only layout this version of the guard reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const CATALOG_VERSION = 0xc3

/**
 * How an asset is priced: none, a Chainlink feed, or an `IPriceSource`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PRICE_KINDS = { unpriced: 0, chainlink: 1, source: 2 } as const

/**
 * An asset's flags in its catalog entry (`Catalog.CASH_LIKE`): rule sets may count a cash-like asset as cash. Every
 * stock lists none.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ASSET_FLAGS = { cashLike: 1 } as const

/**
 * When an asset's market is open: always, or US equity hours (closed at the weekend).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MARKET_HOURS = { always: 0, usEquity: 1 } as const

/**
 * Chainlink's recommendation: prices aren't trusted for an hour after the sequencer comes back.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SEQUENCER_GRACE_SECONDS = 60 * 60

/**
 * Aerodrome's settings allow both single pools and paths.
 */
const BOTH_SHAPES = 3

/**
 * How an asset or cash is priced, as the catalog lists it: with its feed's decimals, which `Catalog.pack` reads from a
 * Chainlink feed (0 for a price source, which answers USD × 1e18, and for none).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CatalogPrice {
  readonly kind: number
  readonly marketHours: number
  readonly source: Address
  readonly feedDecimals: number
}

/**
 * A venue as the catalog lists it, with whether its adapter reads its routes only at the outer layer.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CatalogVenue {
  readonly venue: Venue
  readonly adapter: Address
  readonly target: Address
  readonly opaque: boolean
  readonly settings: Hex
}

/**
 * The fee schedule a catalog lists, with its settings and the recipient `Catalog.pack` reads from it at publish.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CatalogFee {
  readonly schedule: Address
  readonly recipient: Address
  readonly settings: Hex
}

/**
 * A catalog as `Catalogs.publish` takes it, with the stock each asset is.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CatalogInit {
  readonly version: number
  readonly chainId: number
  readonly cash: Address
  readonly cashDecimals: number
  readonly cashPrice: CatalogPrice
  readonly sequencerFeed: Address
  readonly sequencerGrace: number
  readonly assets: ReadonlyArray<
    {
      readonly symbol: StockSymbol
      readonly token: Address
      readonly decimals: number
      readonly price: CatalogPrice
      readonly flags: number
    }
  >
  readonly venues: ReadonlyArray<CatalogVenue>
  readonly fee: CatalogFee
}

/**
 * What `packCatalog` reads of a catalog: the catalog without the stock each asset is or the venue each entry is, with
 * the decimals `Catalog.pack` reads from the chain when it's published.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface PackedCatalog {
  readonly version: number
  readonly chainId: number
  readonly cash: Address
  readonly cashDecimals: number
  readonly cashPrice: CatalogPrice
  readonly sequencerFeed: Address
  readonly sequencerGrace: number
  readonly assets: ReadonlyArray<
    { readonly token: Address; readonly decimals: number; readonly price: CatalogPrice; readonly flags: number }
  >
  readonly venues: ReadonlyArray<
    { readonly adapter: Address; readonly target: Address; readonly opaque: boolean; readonly settings: Hex }
  >
  readonly fee: CatalogFee
}

/**
 * A pool's key, as the Slipstream adapter's settings list it: the high 128 bits of `keccak256(abi.encode(token0,
 * token1, tickSpacing))`, its tokens sorted.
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

const key = (tokenA: Address, tokenB: Address, tickSpacing: number): Hex =>
  numberToHex(poolKey(tokenA, tokenB, tickSpacing), { size: 16 })

/**
 * Every pool the deployment lists, as Aerodrome's settings list them: WETH's and cbBTC's against USDC, then each
 * stock's against USDC and, where it has them, against WETH and cbBTC.
 */
const pools = (deployment: Deployment): ReadonlyArray<Hex> => {
  const { cbBtc, weth } = deployment.hopTokens
  return [
    key(deployment.usdc, weth.token, weth.usdcPool.tickSpacing),
    key(deployment.usdc, cbBtc.token, cbBtc.usdcPool.tickSpacing),
    ...deployment.stocks.flatMap((stock) => [
      ...(stock.pool === null ? [] : [key(deployment.usdc, stock.token, stock.pool.tickSpacing)]),
      ...(stock.hops.weth === null ? [] : [key(weth.token, stock.token, stock.hops.weth.tickSpacing)]),
      ...(stock.hops.cbBtc === null ? [] : [key(cbBtc.token, stock.token, stock.hops.cbBtc.tickSpacing)])
    ])
  ]
}

/**
 * `BpsFee`'s settings: `abi.encode(recipient, maxBps)`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodeBpsFeeSettings = (recipient: Address, maxBps: number): Hex =>
  encodeAbiParameters([{ type: "address" }, { type: "uint16" }], [recipient, maxBps])

/**
 * The network's catalog: USDC as cash (unpriced: worth $1), the sequencer feed, every stock on its Chainlink feed or
 * its price source (unpriced where `UNPRICED_STOCKS` says), Aerodrome, KyberSwap and 0x where the network has them, in
 * that order, and the deployment's fee (`BpsFee`, paying its recipient at most its basis points).
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const catalogInit = (deployment: Deployment): CatalogInit => {
  const { aggregators, exchange } = deployment
  const contracts = currentContracts(deployment)
  const venues: Array<CatalogVenue> = [{
    venue: "pools",
    adapter: contracts.slipstreamVenue,
    target: exchange.router,
    opaque: false,
    settings: concat([numberToHex(BOTH_SHAPES, { size: 1 }), ...pools(deployment)])
  }]
  if (aggregators.kyber !== null) {
    venues.push({
      venue: "kyber",
      adapter: contracts.kyberVenue,
      target: aggregators.kyber.router,
      opaque: true,
      settings: "0x"
    })
  }
  if (aggregators.zeroEx !== null) {
    venues.push({
      venue: "zeroEx",
      adapter: contracts.zeroExVenue,
      target: aggregators.zeroEx.allowanceHolder,
      opaque: true,
      settings: aggregators.zeroEx.settler
    })
  }

  const unpriced = {
    kind: PRICE_KINDS.unpriced,
    marketHours: MARKET_HOURS.always,
    source: zeroAddress,
    feedDecimals: 0
  }
  const priceOf = (stock: Stock): CatalogPrice => {
    if (!isPriced(stock.symbol as StockSymbol)) return unpriced
    return "chainlink" in stock.price
      ? {
        kind: PRICE_KINDS.chainlink,
        marketHours: MARKET_HOURS.usEquity,
        source: stock.price.chainlink,
        feedDecimals: stock.price.decimals
      }
      : { kind: PRICE_KINDS.source, marketHours: MARKET_HOURS.usEquity, source: stock.price.source, feedDecimals: 0 }
  }

  return {
    version: CATALOG_VERSION,
    chainId: deployment.chainId,
    cash: deployment.usdc,
    cashDecimals: deployment.usdcDecimals,
    cashPrice: unpriced,
    sequencerFeed: deployment.sequencerFeed,
    sequencerGrace: SEQUENCER_GRACE_SECONDS,
    assets: deployment.stocks.map((stock) => ({
      symbol: stock.symbol as StockSymbol,
      token: stock.token,
      decimals: stock.decimals,
      price: priceOf(stock),
      flags: 0
    })),
    venues,
    fee: {
      schedule: deployment.fee.schedule,
      recipient: deployment.fee.recipient,
      settings: encodeBpsFeeSettings(deployment.fee.recipient, deployment.fee.maxBps)
    }
  }
}

/**
 * `Catalog.Init`'s ABI, as `Catalogs.publish` takes it.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const CATALOG_INIT_ABI = [{
  type: "tuple",
  components: [
    { type: "uint8", name: "version" },
    { type: "address", name: "cash" },
    {
      type: "tuple",
      name: "cashPrice",
      components: [
        { type: "uint8", name: "kind" },
        { type: "uint8", name: "marketHours" },
        { type: "address", name: "source" }
      ]
    },
    { type: "address", name: "sequencerFeed" },
    { type: "uint32", name: "sequencerGrace" },
    {
      type: "tuple[]",
      name: "assets",
      components: [
        { type: "address", name: "token" },
        {
          type: "tuple",
          name: "price",
          components: [
            { type: "uint8", name: "kind" },
            { type: "uint8", name: "marketHours" },
            { type: "address", name: "source" }
          ]
        },
        { type: "uint8", name: "flags" }
      ]
    },
    {
      type: "tuple[]",
      name: "venues",
      components: [
        { type: "address", name: "adapter" },
        { type: "address", name: "target" },
        { type: "bytes", name: "settings" }
      ]
    },
    {
      type: "tuple",
      name: "fee",
      components: [{ type: "address", name: "schedule" }, { type: "bytes", name: "settings" }]
    }
  ]
}] as const

const priceArgs = ({ kind, marketHours, source }: CatalogPrice) => ({ kind, marketHours, source })

/**
 * `abi.encode(Catalog.Init)`: what `Catalogs.publish` (and `PublishCatalog.s.sol`) takes.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const encodeCatalogInit = (init: PackedCatalog): Hex =>
  encodeAbiParameters(CATALOG_INIT_ABI, [{
    version: init.version,
    cash: init.cash,
    cashPrice: priceArgs(init.cashPrice),
    sequencerFeed: init.sequencerFeed,
    sequencerGrace: init.sequencerGrace,
    assets: init.assets.map(({ flags, price, token }) => ({ token, price: priceArgs(price), flags })),
    venues: init.venues.map(({ adapter, settings, target }) => ({ adapter, target, settings })),
    fee: { schedule: init.fee.schedule, settings: init.fee.settings }
  }])

const HEADER = 126
const ASSET = 45
const VENUE = 47

const priceBlock = (price: CatalogPrice): Hex =>
  encodePacked(["uint8", "uint8", "address", "uint8"], [
    price.kind,
    price.marketHours,
    price.source,
    price.kind === PRICE_KINDS.chainlink ? price.feedDecimals : 0
  ])

/**
 * The bytes `Catalogs` stores `init` as (`Catalog.pack`), with the cash's, the assets' and the feeds' decimals the
 * catalog lists, on the chain it's published on: a 126-byte header (version, the chain id, the counts, cash and its
 * decimals and price, the sequencer feed and grace, the fee schedule, its recipient, where its settings start and their
 * length), 45 bytes per asset (token, decimals, price, flags), 47 per venue
 * (adapter, target, whether it's opaque, where its settings start and their length), then the venues' settings and the
 * fee schedule's.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const packCatalog = (init: PackedCatalog): Hex => {
  let settingsAt = HEADER + init.assets.length * ASSET + init.venues.length * VENUE
  const venues = init.venues.map((venue) => {
    const entry = encodePacked(["address", "address", "uint8", "uint32", "uint16"], [
      venue.adapter,
      venue.target,
      venue.opaque ? 1 : 0,
      settingsAt,
      size(venue.settings)
    ])
    settingsAt += size(venue.settings)
    return entry
  })
  return concat([
    encodePacked(["uint8", "uint64", "uint16", "uint8", "address", "uint8"], [
      init.version,
      BigInt(init.chainId),
      init.assets.length,
      init.venues.length,
      init.cash,
      init.cashDecimals
    ]),
    priceBlock(init.cashPrice),
    encodePacked(["address", "uint32"], [init.sequencerFeed, init.sequencerGrace]),
    encodePacked(["address", "address", "uint32", "uint16"], [
      init.fee.schedule,
      init.fee.recipient,
      settingsAt,
      size(init.fee.settings)
    ]),
    ...init.assets.map((asset) =>
      concat([
        encodePacked(["address", "uint8"], [asset.token, asset.decimals]),
        priceBlock(asset.price),
        numberToHex(asset.flags, { size: 1 })
      ])
    ),
    ...venues,
    ...init.venues.map((venue) => venue.settings),
    init.fee.settings
  ])
}

/**
 * Where `Catalogs` stores the network's catalog: its address, which follows from its bytes.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const catalogOf = (deployment: Deployment): Address =>
  configPointer(currentContracts(deployment).catalogs, packCatalog(catalogInit(deployment)))

/**
 * The catalog's index of `venue` on the network, `null` where it has none.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const venueIndex = (init: CatalogInit, venue: Venue): number | null => {
  const index = init.venues.findIndex((listed) => listed.venue === venue)
  return index === -1 ? null : index
}

/**
 * The catalog's index of `symbol`, `null` where it isn't listed.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const assetIndex = (init: CatalogInit, symbol: StockSymbol): number | null => {
  const index = init.assets.findIndex((asset) => asset.symbol === symbol)
  return index === -1 ? null : index
}
