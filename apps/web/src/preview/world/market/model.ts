// What the preview's market slice holds: the market's settings and prices, and the account's money, trades and
// intents, changed in place by the mock API and the panel.
import type { Payer } from "@bluechip/domain/gas/Gas"
import type { AgentId, AutomationId, IntentId, SigningRequestId } from "@bluechip/domain/Ids"
import type { Intent, IntentStatus, Leg } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Transfer } from "@bluechip/domain/portfolio/Transfer"
import type { RoutePlan } from "@bluechip/domain/trading/Route"
import type { Trade } from "@bluechip/domain/trading/Trade"
import type { Cast } from "../cast.ts"
import type { DayMove, LivePrice, PriceBook } from "./prices.ts"

/** The market's session as the panel sets it: the four moving sessions, or prices paused for a weekend or a holiday. */
export type SessionSetting = "regular" | "preMarket" | "afterHours" | "overnight" | "weekend" | "holiday"

/** How Chainlink's feeds answer. */
export type FeedSetting = "live" | "paused" | "stale"

/**
 * Whether prices disagree: the stock market over 1% from Chainlink (a warning before signing), or the pools over 1%
 * from it (the price check refuses the trade).
 */
export type ApartSetting = "none" | "market" | "pool"

/** How the trades you sign with Face ID end once sent: filled, failed on Base, or never answered (still sending). */
export type SignedTradeOutcome = "filled" | "failed" | "stuck"

/** A trade, the automation whose run made it, if any, and once filled, what its gas cost and who paid. */
export interface TradeRecord {
  trade: Trade
  readonly automationId: AutomationId | null
  gas?: { readonly usd: number; readonly payer: Payer }
}

/** An intent's status, and when it moved there. */
export interface IntentStep {
  readonly status: IntentStatus
  readonly at: number
}

/**
 * An intent, the automation whose run made it, if any, the route plan it was sent with (its candidates), and the
 * statuses it moved through while the tab was open (before that, its audit entries are told from where it ended).
 */
export interface IntentRecord {
  intent: Intent
  readonly automationId: AutomationId | null
  plan?: RoutePlan
  steps?: Array<IntentStep>
}

/** Shares that arrived or left outside bluechip's trades, found by reconciliation (flagged in the ledger). */
interface Adjustment {
  readonly symbol: StockSymbol
  /** Signed: positive when shares arrived. */
  readonly shares: bigint
  /** The market price when it was found, dollars. */
  readonly price: number
  readonly at: number
}

/** What a passkey signature sends: your own trade (`intentId: null`, a trade of `trades`), or intents. */
export interface SigningPlan {
  readonly id: SigningRequestId
  readonly kind: "trade" | "intents"
  readonly agentId: AgentId | null
  readonly legs: ReadonlyArray<{ readonly intentId: IntentId | null; readonly leg: Leg }>
  readonly expiresAt: number
}

export interface MarketSlice {
  session: SessionSetting
  feeds: FeedSetting
  move: DayMove
  apart: ApartSetting
  /** SpaceX without a market or Chainlink price. */
  missingPrice: boolean
  /** Whether prices tick every few seconds in the tab. */
  ticking: boolean
  /** How the trades you sign end: yours, and agents' you approve. */
  signedTrades: SignedTradeOutcome
  readonly book: PriceBook
  prices: Map<StockSymbol, LivePrice>
  /** USDC base units. */
  cash: bigint
  /** Share base units by stock. */
  holdings: Map<StockSymbol, bigint>
  trades: Array<TradeRecord>
  intents: Array<IntentRecord>
  /** Deposits and withdrawals, for the activity feed. */
  transfers: Array<Transfer>
  adjustments: Array<Adjustment>
  requests: Map<string, SigningPlan>
  /** Each agent's nonce lane: its own line of trades. */
  lanes: Map<AgentId, number>
  /** The next number for a made-up id. */
  nextId: number
}

/** The parts of the world trading reads: the cast (its agents) and the market slice. */
export interface MarketWorld {
  readonly cast: Cast
  readonly market: MarketSlice
}
