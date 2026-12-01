/**
 * Builds the devnet's state once: a bare Anvil on Base's hardfork gets every contract bluechip uses at its real
 * address, copied from a fork of Base (the code, and the storage each call reads), plus real B20 stock tokens, WETH and
 * cbBTC, every Slipstream pool the deployment lists with liquidity, settable price feeds, stand-ins for Kyber and 0x,
 * Circle's paymaster, Base's L1 fee oracle, bluechip's contracts and Base's catalog, published. The result is Anvil's
 * own state dump, which each test worker's Anvil loads in one call.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import * as Namera from "@namera-ai/contracts"
import * as Effect from "effect/Effect"
import { type Address, decodeFunctionResult, encodeFunctionData, type Hex, keccak256, pad, parseAbi, toHex } from "viem"
import { ADMIN } from "../Accounts.ts"
import { Anvil } from "../Anvil.ts"
import { publishCatalog } from "../Catalogs.ts"
import { DevnetError } from "../DevnetError.ts"
import * as Instances from "../internal/instances.ts"
import { POOL_SEEDER, poolsOf } from "../Pools.ts"
import { balanceSlot } from "../Tokens.ts"
import { gasPriceOracleSample, installCirclePaymaster } from "./Gas.ts"
import { installPools } from "./Liquidity.ts"
import { copyCode, copyPrestate, type Sample } from "./Prestate.ts"
import { installFeeds, installStocks } from "./Stocks.ts"
import { installVenues, type VenueCode } from "./Venues.ts"

const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11"
const kernel = Namera.External.kernel["3.3"]

const abi = parseAbi([
  "function createPool(address tokenA, address tokenB, int24 tickSpacing, uint160 sqrtPriceX96) returns (address)",
  "function getPoolSwapHook(address pool) view returns (address)",
  "function clPoolTape() view returns (address)",
  "function exactInputSingle((address tokenIn, address tokenOut, int24 tickSpacing, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) returns (uint256)",
  "function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96) returns (uint256, uint160, uint32)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function approveFactory(address factory, bool approval)",
  "function stake(address entryPoint, uint32 unstakeDelay) payable"
])

/**
 * A contract bluechip deploys: its label (the CREATE2 salt's preimage), its address and its creation code.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Policy {
  readonly label: string
  readonly address: Address
  readonly initCode: Hex
}

/**
 * The code the capture installs that isn't on Base: the devnet's helpers (`packages/devnet/contracts`: the feed, the
 * seeder and the aggregator stand-ins) and paper's allowance holder (`contracts/`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface CaptureCode {
  readonly mockFeed: Hex
  readonly poolSeeder: Hex
  readonly venues: VenueCode
}

/**
 * The calls whose reads the devnet needs on Base:
 * - making a pool at each tick spacing, and the factory's swap hook, which every pool calls around a swap and which records the swap only
 *   with enough gas left (so estimates come in short, as on Base);
 * - moving USDC, WETH and cbBTC, and reading their decimals (a catalog reads USDC's when it's published);
 * - a swap on NVDA's pool, with the storage of the hook and what it reads but not the pool's records: those would make
 *   the devnet's own `createPool` revert (`TargetAlreadyRecorded`);
 * - a quote (code only), and Base's L1 fee.
 */
const samplesOf = (deployment: Deployment, tape: Address): ReadonlyArray<Sample> => {
  const { exchange: { factory, quoter, router }, usdc } = deployment
  const nvda = deployment.stocks.find((stock) => stock.symbol === "NVDA")!
  const amount = BigInt(10_000_000)
  const all = () => true
  const sample = (to: Address, data: Hex, keepStorage: Sample["keepStorage"] = all): Sample => ({
    call: { to, data },
    keepStorage
  })
  const poolRecords = new Set([factory.toLowerCase(), tape.toLowerCase()])
  const moves = [usdc, deployment.hopTokens.weth.token, deployment.hopTokens.cbBtc.token].flatMap((token) => [
    sample(token, encodeFunctionData({ abi, functionName: "transfer", args: [POOL_SEEDER, amount] })),
    sample(token, encodeFunctionData({ abi, functionName: "approve", args: [POOL_SEEDER, amount] })),
    sample(token, encodeFunctionData({ abi, functionName: "decimals" }))
  ])

  // The factory keeps a fee per tick spacing: a sample per spacing the pools use copies each.
  const spacings = [...new Set(poolsOf(deployment).map((pool) => pool.tickSpacing))]
  const creations = spacings.map((spacing) =>
    sample(
      factory,
      encodeFunctionData({
        abi,
        functionName: "createPool",
        args: [usdc, "0xb200000000000000000000000000000000000001", spacing, BigInt(2) ** BigInt(96)]
      })
    )
  )

  return [
    ...creations,
    ...moves,
    sample(factory, encodeFunctionData({ abi, functionName: "getPoolSwapHook", args: [nvda.pool!.address] })),
    sample(
      router,
      encodeFunctionData({
        abi,
        functionName: "exactInputSingle",
        args: [{
          tokenIn: usdc,
          tokenOut: nvda.token,
          tickSpacing: nvda.pool!.tickSpacing,
          recipient: ADMIN,
          deadline: BigInt(2) ** BigInt(40),
          amountIn: amount,
          amountOutMinimum: BigInt(0),
          sqrtPriceLimitX96: BigInt(0)
        }]
      }),
      (address) => !poolRecords.has(address)
    ),
    sample(
      quoter,
      encodeFunctionData({
        abi,
        functionName: "quoteExactInputSingleV3",
        args: [nvda.pool!.address, usdc, amount, BigInt(0)]
      }),
      () => false
    ),
    gasPriceOracleSample(deployment)
  ]
}

const nameraAddresses = (): ReadonlyArray<Address> =>
  Object.values(Namera).flatMap((module) =>
    typeof module === "object" && module !== null && "addressV1" in module ? [module.addressV1 as Address] : []
  )

// ZeroDev's FactoryStaker as on every mainnet: it approves the Kernel 3.3 factory and holds 0.1 ETH of EntryPoint
// stake with a one-day delay, which ERC-7562 needs for account deployment through it (as Namera's devnet sets it).
const stakeKernelFactory = Effect.fnUntraced(function*(bare: Anvil["Service"], entryPoint: Address) {
  const ownerSlot = "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffff74873927"
  yield* bare.setStorage(kernel.factoryStaker, ownerSlot, pad(ADMIN))
  yield* bare.send("approving the Kernel factory", {
    to: kernel.factoryStaker,
    data: encodeFunctionData({ abi, functionName: "approveFactory", args: [kernel.factory, true] })
  })
  yield* bare.send("staking the Kernel FactoryStaker", {
    to: kernel.factoryStaker,
    value: BigInt(10) ** BigInt(17),
    data: encodeFunctionData({ abi, functionName: "stake", args: [entryPoint, 86_400] })
  })
})

// bluechip's contracts, deployed as on Base (CREATE2 through the deterministic deployer, which Anvil has at genesis),
// and Base's sequencer uptime feed: up (answer 0) since long ago.
const installPolicies = Effect.fnUntraced(function*(
  bare: Anvil["Service"],
  deployment: Deployment,
  options: { readonly policies: ReadonlyArray<Policy>; readonly create2Deployer: Address; readonly mockFeed: Hex }
) {
  for (const policy of options.policies) {
    yield* bare.send(`deploying ${policy.label}`, {
      to: options.create2Deployer,
      data: `${keccak256(toHex(policy.label))}${policy.initCode.slice(2)}`
    })
    const code = yield* bare.use("eth_getCode", (client) => client.getCode({ address: policy.address }))
    if (code === undefined || code === "0x") {
      return yield* new DevnetError({ operation: `deploying ${policy.label}`, cause: `nothing at ${policy.address}` })
    }
  }

  yield* bare.setCode(deployment.sequencerFeed, options.mockFeed)
  yield* bare.setStorage(deployment.sequencerFeed, pad("0x01"), pad("0x01"))
})

/**
 * Captures the devnet: forks Base at `forkBlock` through `forkRpcUrl`, builds the bare chain for `deployment` from
 * it, and returns the bare chain's state dump (gzipped JSON, as `anvil_dumpState` gives it).
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const capture = Effect.fnUntraced(function*(options: {
  readonly deployment: Deployment
  readonly forkRpcUrl: string
  readonly forkBlock: bigint
  readonly code: CaptureCode
  /** bluechip's own contracts, deployed through the CREATE2 deployer at their addresses on Base. */
  readonly policies: ReadonlyArray<Policy>
  readonly create2Deployer: Address
  readonly log: (message: string) => void
}) {
  const { deployment, log } = options
  yield* Instances.startOnPort(
    "the fork",
    Instances.forkAnvil({ forkUrl: options.forkRpcUrl, forkBlock: options.forkBlock, port: FORK_PORT })
  )
  yield* Instances.startOnPort("the bare chain", Instances.bareAnvil({ admin: ADMIN, port: BARE_PORT }))
  const fork = Anvil.make(`http://localhost:${FORK_PORT}`)
  const bare = Anvil.make(`http://localhost:${BARE_PORT}`)

  // The fork's admin needs USDC and an approval for the swap and transfers to trace.
  yield* fork.setStorage(deployment.usdc, balanceSlot("USDC", ADMIN)!, BigInt(10) ** BigInt(12))
  yield* fork.send("approving the router on the fork", {
    to: deployment.usdc,
    data: encodeFunctionData({
      abi,
      functionName: "approve",
      args: [deployment.exchange.router, BigInt(10) ** BigInt(12)]
    })
  })

  log("copying Aerodrome, USDC, WETH, cbBTC and Base's L1 fee oracle")
  const tape = decodeFunctionResult({
    abi,
    functionName: "clPoolTape",
    data: yield* fork.call({
      to: deployment.exchange.factory,
      data: encodeFunctionData({ abi, functionName: "clPoolTape" })
    })
  })
  const copied = yield* copyPrestate(fork, bare, samplesOf(deployment, tape))
  log(`  ${copied.length} contracts with the storage they read`)

  log("copying EntryPoint 0.7, Kernel 3.3, Namera and Multicall3")
  yield* copyCode(fork, bare, [
    deployment.entryPoint,
    Namera.External.entryPoint["0.7"].senderCreator,
    kernel.factory,
    kernel.factoryStaker,
    kernel.implementation,
    kernel.ecdsaValidator,
    ...nameraAddresses(),
    MULTICALL3
  ])
  yield* stakeKernelFactory(bare, deployment.entryPoint)

  log("copying Circle's paymaster from an operation it pays for")
  yield* installCirclePaymaster(fork, bare, deployment)

  log("creating the stock tokens and the price feeds")
  yield* installStocks(fork, bare, deployment)
  yield* installFeeds(fork, bare, deployment, options.code.mockFeed)

  log("creating and seeding the pools")
  yield* installPools(bare, deployment, options.code.poolSeeder, log)

  log("installing Kyber's and 0x's stand-ins")
  yield* installVenues(bare, deployment, options.code.venues)

  log("deploying bluechip's contracts and Base's sequencer feed")
  yield* installPolicies(bare, deployment, {
    policies: options.policies,
    create2Deployer: options.create2Deployer,
    mockFeed: options.code.mockFeed
  })

  log("publishing Base's catalog")
  yield* publishCatalog(bare, deployment)

  return yield* bare.dumpState
}, Effect.scoped)

const FORK_PORT = 18_646
const BARE_PORT = 18_647
