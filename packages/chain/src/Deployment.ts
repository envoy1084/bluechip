/**
 * What bluechip uses on one network: its chain, USDC, the entry point, the exchange, the stocks and their feeds,
 * bluechip's own contracts, the explorer, and on paper the operator. The network's catalog is built from it
 * (`policies/CatalogConfig.ts`), so its address follows from what the deployment lists. Code reads addresses from a network's
 * {@link Deployment} (`ChainDeployment`), never from module constants; the ABIs are the same everywhere.
 *
 * @since 0.0.0
 */
import type { Address } from "viem"
import type { base, baseSepolia } from "viem/chains"
import type { Network } from "./Network.ts"

/**
 * Where a stock's price comes from: a Chainlink-shaped feed (a total-return price, US equity hours 24/5) and the
 * decimals of its answer, or an `IPriceSource` (`price(token)` answers USD × 1e18 per whole token, when it was set and
 * whether its market is open; a pull oracle's source takes a signed report through `update(report)` first).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Pricing =
  | { readonly chainlink: Address; readonly decimals: number }
  | { readonly source: Address }

/**
 * A stock bluechip trades: its token and its decimals, and where its price comes from. Its symbol, name and logo are
 * the same on every network. The app counts shares in 8 decimals and prices in USD × 1e8 whatever the chain's
 * decimals are (`Units.ts` scales between them).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Stock {
  readonly symbol: string
  readonly name: string
  readonly token: Address
  readonly decimals: number
  readonly price: Pricing
  /** Its USDC pool in the network's exchange, with its tick spacing; `null` when it has none to trade in. */
  readonly pool: Pool | null
  /** Its pools against WETH and cbBTC, where it has one: the hops of a path (NVDA and GOOGL trade against WETH, MSTR
   * against cbBTC on Base). */
  readonly hops: { readonly weth: Pool | null; readonly cbBtc: Pool | null }
  /** The company's logo as Coinbase publishes it for the token (its tokenized-stocks API); `null` when it has none. */
  readonly logoUrl: string | null
}

/**
 * A pool of the exchange: its address and tick spacing.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Pool {
  readonly address: Address
  readonly tickSpacing: number
}

/**
 * A token a path goes through, priced by its Chainlink feed: WETH or cbBTC, with the token's decimals and the feed's.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface HopToken {
  readonly token: Address
  readonly decimals: number
  readonly feed: Address
  readonly feedDecimals: number
  /** Its pool against USDC: the first hop of a buy through it, the last of a sale. */
  readonly usdcPool: Pool
}

/**
 * The aggregators an agent may trade through: KyberSwap's router, and 0x's `AllowanceHolder` with the Settler it
 * hands tokens to (0x rotates its Settler: this is the one its routes use now). `null` where the network has none.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Aggregators {
  readonly kyber: { readonly router: Address } | null
  readonly zeroEx: { readonly allowanceHolder: Address; readonly settler: Address } | null
}

/**
 * The exchange the stocks trade in, with Aerodrome Slipstream's interfaces: the factory that knows the pools, the swap
 * router and the quoter (`quoteExactInputSingleV3`, called with `eth_call`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Exchange {
  readonly factory: Address
  readonly router: Address
  readonly quoter: Address
}

/**
 * bluechip's fee on agents' trades, as the network's catalog lists it: the fee schedule (`BpsFee`, at its CREATE2
 * address on every network), who it pays and the most it allows, in basis points of what an operation traded. The
 * plan's rate is chosen off chain, up to `maxBps`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Fee {
  readonly schedule: Address
  readonly recipient: Address
  readonly maxBps: number
}

/**
 * One version of bluechip's contracts, as `contracts build` (Base) or paper's deploy placed them: where catalogs are
 * published, the guard an agent's session runs in both slots and its modules (`agentConfigs`, which stores agents'
 * configurations, and `pricing`), the standard rules, Namera's session hook the guard runs through, the venue
 * adapters, and the recovery delay.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Contracts {
  readonly catalogs: Address
  readonly agentConfigs: Address
  readonly pricing: Address
  readonly tradeGuard: Address
  readonly standardRules: Address
  readonly sessionHook: Address
  readonly slipstreamVenue: Address
  readonly kyberVenue: Address
  readonly zeroExVenue: Address
  readonly recoveryDelayPolicy: Address
}

/**
 * bluechip's contracts by version label (`v0` until the external audit): the `current` one, which every new lock, change and renewal compiles
 * against, and the earlier ones sessions locked before still run on. The guard and its plug-ins are immutable, so a new
 * version is new addresses, and an agent moves to it only by its owner signing a new session.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ContractVersions {
  readonly current: string
  readonly versions: { readonly [label: string]: Contracts }
}

/**
 * The contracts one agent's session runs, recorded when it is locked: its version's label, the guard in both of its
 * slots, the rule set the guard calls and the hook it runs through. Reads about the session (its usage, a simulation as
 * the agent, a refusal) go to these, never to the deployment's current ones. `movedFrom` is the release the agent
 * moved from (its guard, rule set and hook), whose ledgers the session's configuration carries over; every later
 * session on the same release keeps it, so the guard's policies compile the same and a change swaps only what changed.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface SessionContracts {
  readonly version: string
  readonly tradeGuard: Address
  readonly standardRules: Address
  readonly sessionHook: Address
  readonly movedFrom?: Omit<SessionContracts, "movedFrom"> | undefined
}

/**
 * One network's deployment. `local` is Base's (the devnet copies Base at the same addresses); `paper` is set on the
 * paper network, where bluechip's operator mints test money and writes the feeds (through `feedWriter`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Deployment {
  readonly network: Network
  readonly chain: typeof base | typeof baseSepolia
  readonly chainId: number
  /** USDC: Circle's on Base, bluechip's test USDC on paper. */
  readonly usdc: Address
  /** USDC's decimals on this chain; the app counts it in 6 whatever they are. */
  readonly usdcDecimals: number
  /** ERC-4337 EntryPoint v0.7, the one Kernel 3.3 and Namera use. */
  readonly entryPoint: Address
  /** Chainlink's L2 sequencer uptime feed (a stub that is always up on paper). */
  readonly sequencerFeed: Address
  readonly exchange: Exchange
  /** WETH and cbBTC, the tokens paths go through. */
  readonly hopTokens: { readonly weth: HopToken; readonly cbBtc: HopToken }
  readonly aggregators: Aggregators
  /**
   * Gas: Circle's USDC paymaster (`null` where the account's USDC can't pay, as paper's test USDC) and Base's
   * `GasPriceOracle`, which prices an operation's L1 data.
   */
  readonly gas: { readonly circlePaymaster: Address | null; readonly gasPriceOracle: Address }
  /** Every stock, in the order its catalog lists them (the same symbols, in the same order, on every network). */
  readonly stocks: ReadonlyArray<Stock>
  readonly contracts: ContractVersions
  /** The fee the catalog lists: its schedule, recipient and maximum. */
  readonly fee: Fee
  /**
   * The block explorer's base URL (`<url>/tx/<hash>`, `<url>/token/<address>`). The local chain links to BaseScan,
   * as its addresses are Base's.
   */
  readonly explorerUrl: string
  /**
   * ENS's ENSIP-19 `L2ReverseRegistrar` on this chain, where an account sets its primary name (`setName`); `null`
   * where it isn't (the devnet doesn't copy it).
   */
  readonly reverseRegistrar: Address | null
  /** ERC-8004's registries on this chain, where agents are listed; `null` where they aren't (the devnet). */
  readonly erc8004: { readonly identityRegistry: Address; readonly reputationRegistry: Address } | null
  /** Paper's operator and feed writer, and whether its addresses are only predicted (paper not deployed yet). */
  readonly paper: { readonly operator: Address; readonly feedWriter: Address; readonly predicted: boolean } | null
}

/**
 * The Chainlink feed that prices `stock`, `null` when a price source does.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const feedOf = (stock: Stock): Address | null => "chainlink" in stock.price ? stock.price.chainlink : null

/**
 * The deployment's current contracts, which new sessions compile against.
 *
 * **Example** (Base's current guard)
 *
 * ```ts import.meta.vitest
 * import { deploymentOf } from "@bluechip/chain/ChainDeployment"
 * import { currentContracts } from "@bluechip/chain/Deployment"
 *
 * const base = deploymentOf("base")
 * currentContracts(base) === base.contracts.versions[base.contracts.current] // => true
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const currentContracts = (deployment: Deployment): Contracts => {
  const contracts = deployment.contracts.versions[deployment.contracts.current]
  // A deployment is static data: one naming a current version it doesn't list is a bug, never a state to handle.
  if (contracts === undefined) throw new Error(`Deployment: no contracts for ${deployment.contracts.current}`)
  return contracts
}

/**
 * The contracts a session locked now runs: the current version's guard, rule set and hook.
 *
 * **Example** (A new session's contracts)
 *
 * ```ts import.meta.vitest
 * import { deploymentOf } from "@bluechip/chain/ChainDeployment"
 * import { sessionContracts } from "@bluechip/chain/Deployment"
 *
 * sessionContracts(deploymentOf("base")).version
 * // => "v0"
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const sessionContracts = (deployment: Deployment): SessionContracts => {
  const { sessionHook, standardRules, tradeGuard } = currentContracts(deployment)
  return { version: deployment.contracts.current, tradeGuard, standardRules, sessionHook }
}
