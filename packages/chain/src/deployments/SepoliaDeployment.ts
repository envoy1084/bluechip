/**
 * Paper money on Base Sepolia: the addresses paper's deploy placed (or, before it's deployed, where they go:
 * `sepoliaAddresses.predicted`), with each stock's name and logo from Base's record. Its pools are the paper
 * exchange's, which takes Slipstream's calls, at the tick spacings of `contracts/script/config/PaperListing.sol`.
 *
 * @since 0.0.0
 */
import * as SessionHook from "@namera-ai/contracts/SessionHook"
import { baseSepolia } from "viem/chains"
import type { Deployment, Pool } from "../Deployment.ts"
import { agentConfigs, bpsFee, pricing } from "../policies/Deployed.ts"
import { baseDeployment, TREASURY_SAFE } from "./Base.ts"
import { sepoliaAddresses } from "./Sepolia.ts"

/** Paper's tick spacings, as `PaperListing` creates its pools. */
const SPACING = { stockUsdc: 10, usdcWeth: 50, usdcCbBtc: 50, stockWeth: 50, stockCbBtc: 10 } as const

const pool = (address: `0x${string}` | null, tickSpacing: number): Pool | null =>
  address === null ? null : { address, tickSpacing }

/**
 * Base Sepolia, for paper money.
 *
 * @stability unstable
 * @category deployments
 * @since 0.0.0
 */
export const sepoliaDeployment: Deployment = {
  network: "sepolia",
  chain: baseSepolia,
  chainId: baseSepolia.id,
  usdc: sepoliaAddresses.usdc,
  // Paper's tokens and feeds have Base's decimals (`contracts/src/paper/`).
  usdcDecimals: 6,
  // The canonical EntryPoint v0.7 is at the same address on every chain.
  entryPoint: baseDeployment.entryPoint,
  sequencerFeed: sepoliaAddresses.sequencerFeed,
  exchange: {
    factory: sepoliaAddresses.exchange.factory,
    router: sepoliaAddresses.exchange.router,
    quoter: sepoliaAddresses.exchange.quoter
  },
  hopTokens: {
    weth: {
      token: sepoliaAddresses.weth,
      decimals: 18,
      feed: sepoliaAddresses.ethFeed,
      feedDecimals: 8,
      usdcPool: { address: sepoliaAddresses.usdcWethPool, tickSpacing: SPACING.usdcWeth }
    },
    cbBtc: {
      token: sepoliaAddresses.cbBtc,
      decimals: 8,
      feed: sepoliaAddresses.cbBtcFeed,
      feedDecimals: 8,
      usdcPool: { address: sepoliaAddresses.usdcCbBtcPool, tickSpacing: SPACING.usdcCbBtc }
    }
  },
  // Paper's own copies: its aggregator takes Kyber's calls, its holder and Settler 0x's.
  aggregators: {
    kyber: { router: sepoliaAddresses.exchange.aggregator },
    zeroEx: { allowanceHolder: sepoliaAddresses.exchange.allowanceHolder, settler: sepoliaAddresses.exchange.settler }
  },
  // Circle's paymaster on Base Sepolia takes Circle's test USDC, not paper's: paper runs sponsored.
  gas: { circlePaymaster: null, gasPriceOracle: baseDeployment.gas.gasPriceOracle },
  stocks: sepoliaAddresses.stocks.map((paper) => {
    const stock = baseDeployment.stocks.find((candidate) => candidate.symbol === paper.symbol)
    return {
      symbol: paper.symbol,
      name: stock?.name ?? paper.symbol,
      token: paper.token,
      decimals: 8,
      price: { chainlink: paper.feed, decimals: 8 },
      pool: { address: paper.pool, tickSpacing: SPACING.stockUsdc },
      hops: { weth: pool(paper.wethPool, SPACING.stockWeth), cbBtc: pool(paper.cbBtcPool, SPACING.stockCbBtc) },
      logoUrl: stock?.logoUrl ?? null
    }
  }),
  contracts: {
    current: "v0",
    // The guard's modules are at their CREATE2 addresses on every network, as `BpsFee` is: paper's land with its next
    // deploy.
    versions: { v0: { ...sepoliaAddresses.contracts, agentConfigs, pricing, sessionHook: SessionHook.addressV1 } }
  },
  // `BpsFee` is at its CREATE2 address on every network (paper's lands with its next deploy); paper's fees and plan
  // payments go to the treasury Safe, as Base's do.
  fee: { schedule: bpsFee, recipient: TREASURY_SAFE, maxBps: 50 },
  explorerUrl: "https://sepolia.basescan.org",
  reverseRegistrar: "0x00000BeEF055f7934784D6d81b6BC86665630dbA",
  erc8004: {
    identityRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e",
    reputationRegistry: "0x8004B663056A597Dffe9eCcC1965A193B7388713"
  },
  paper: {
    operator: sepoliaAddresses.operator,
    feedWriter: sepoliaAddresses.feedWriter,
    predicted: sepoliaAddresses.predicted
  }
}
