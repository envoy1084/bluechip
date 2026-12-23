// Example data for the Portfolio page: results from the ledger, what each stock and agent added, and withdrawals.
// Made up, in the shape the web app reads from the server.
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { HOLDINGS, OTHER_ADDRESS } from "../money/examples.ts"

const held = HOLDINGS.reduce((sum, holding) => sum + holding.value, 0)

/** Example results: what you paid for what you hold, what it made, and what your trades cost. */
const PERFORMANCE = {
  cost: 12_240.5,
  realised: 312.4,
  unrealised: held - 12_240.5,
  fees: 18.22,
  bluechipFees: 6.12,
  slippage: 6.91,
  gas: "0.00031 ETH",
  trades: 37
} as const

export const PROFIT = PERFORMANCE.realised + PERFORMANCE.unrealised

/** What every trade cost, as `costsSentence` says it under the chart. */
export const COSTS_SENTENCE =
  `$${PERFORMANCE.fees} in pool fees, $${PERFORMANCE.bluechipFees} in bluechip fees and $${PERFORMANCE.slippage} of ` +
  `slippage, plus ${PERFORMANCE.gas} of gas`

/** What a stock added: its cost and worth while held, or what selling it all realised. */
interface StockLine {
  readonly symbol: string
  readonly name: string
  readonly detail: string
  readonly profit: number
}

export const STOCK_LINES: ReadonlyArray<StockLine> = [
  { symbol: "NVDA", name: "Nvidia", detail: "Cost $3,412.80, worth $3,903.57", profit: 532.19 },
  { symbol: "MSFT", name: "Microsoft", detail: "Cost $2,301.15, worth $2,484.31", profit: 201.02 },
  { symbol: "GOOGL", name: "Alphabet", detail: "Cost $1,760.40, worth $1,909.20", profit: 148.8 },
  { symbol: "AAPL", name: "Apple", detail: "Cost $3,040.00, worth $3,078.43", profit: 38.43 },
  { symbol: "AMZN", name: "Amazon", detail: "Sold, realised −$41.10", profit: -41.1 },
  { symbol: "TSLA", name: "Tesla", detail: "Cost $1,726.15, worth $1,726.67", profit: -86.28 }
]

/** What an agent added: its trades and what they realised. */
interface AgentLine {
  readonly id: string
  readonly name: string
  readonly detail: string
  readonly profit: number
}

export const AGENT_LINES: ReadonlyArray<AgentLine> = [
  { id: "agent-steady-growth", name: "Steady Growth", detail: "24 trades, +$286.40 realised", profit: 611.25 },
  { id: "agent-dip-buyer", name: "Dip Buyer", detail: "9 trades", profit: 104.6 }
]

/** One withdrawal as the cash card lists it, with where it stands. */
export interface Withdrawal {
  readonly id: string
  readonly amount: number
  readonly date: string
  readonly to: string
  /** The address's primary name on Base, when it has one. */
  readonly name?: string
  readonly status: { readonly label: string; readonly tone: StatusTone }
  readonly onBase: boolean
}

export const WITHDRAWALS: ReadonlyArray<Withdrawal> = [
  {
    id: "w4",
    amount: 250,
    date: "Mon 30 Nov",
    to: OTHER_ADDRESS,
    status: { label: "On its way", tone: "pending" },
    onBase: false
  },
  {
    id: "w3",
    amount: 1200,
    date: "Fri 20 Nov",
    to: "0x5aE14c7B92d03F6e8A1b4C9D2e7f0A3b6C8d1E4f",
    name: "jesse.base.eth",
    status: { label: "Sent", tone: "positive" },
    onBase: true
  },
  {
    id: "w2",
    amount: 75,
    date: "Tue 10 Nov",
    to: "0x3bD02a91E7cF4d6A85e0b9F1c2D7a4E6f80C19b5",
    status: { label: "Didn't go through", tone: "negative" },
    onBase: false
  },
  {
    id: "w1",
    amount: 500,
    date: "Mon 2 Nov",
    to: OTHER_ADDRESS,
    status: { label: "Sent", tone: "positive" },
    onBase: true
  }
]
