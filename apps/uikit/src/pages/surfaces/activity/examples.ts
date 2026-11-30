// Example activity for the Activity page, in the words the web app's activity text writes (`lib/activityText.ts`):
// trades, deposits and withdrawals across three days. Made up.
import type { StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { ACCOUNT_ADDRESS, OTHER_ADDRESS } from "../money/examples.ts"

/** Who sent a trade: you, or one of your agents. */
export type Who = { readonly _tag: "you" } | { readonly _tag: "agent"; readonly id: string; readonly name: string }

/** A trade's facts, as its row (once filled) and its details say them. */
export interface TradeFacts {
  readonly side: "buy" | "sell"
  readonly name: string
  readonly filled: boolean
  readonly paid: string
  readonly shares: string
  readonly price: string
  readonly chainlink: string
  readonly fairPrice: string
}

/** One item of activity, as the list shows it. */
export interface ExampleActivity {
  readonly id: string
  readonly day: string
  /** A trade or a stock moved leads with its chip; cash in or out with an illustration. */
  readonly lead: { readonly _tag: "stock"; readonly symbol: string } | {
    readonly _tag: "cash"
    readonly kind: "deposit" | "withdrawal"
  }
  readonly title: string
  readonly status: { readonly label: string; readonly tone: StatusTone }
  readonly at: Date
  readonly time: string
  readonly who?: Who
  readonly detail: string
  /** What went wrong, calmly, when it didn't go through. */
  readonly problem?: string
  readonly trade?: TradeFacts
  /** The details sheet's facts, for a transfer. */
  readonly transfer?: {
    readonly type: string
    readonly amount: string
    readonly address: string
    readonly txHash: string | null
  }
  readonly txHash?: string | null
}

const at = (day: number, hours: number, minutes: number) => new Date(Date.UTC(2026, 10, day, hours, minutes))
const STEADY: Who = { _tag: "agent", id: "agent-steady-growth", name: "Steady Growth" }
const DIP: Who = { _tag: "agent", id: "agent-dip-buyer", name: "Dip Buyer" }

export const ACTIVITY: ReadonlyArray<ExampleActivity> = [
  {
    id: "t-nvda",
    day: "Today",
    lead: { _tag: "stock", symbol: "NVDA" },
    title: "Bought $150.00 of Nvidia",
    status: { label: "Filled", tone: "positive" },
    at: at(30, 15, 42),
    time: "15:42",
    who: { _tag: "you" },
    detail: "0.82141 shares at $182.61",
    trade: {
      side: "buy",
      name: "Nvidia",
      filled: true,
      paid: "$150.00",
      shares: "0.82141 shares",
      price: "$182.61 a share",
      chainlink: "$182.45",
      fairPrice: "0.09% worse than Chainlink"
    },
    txHash: "0x4f1e9a0c2b7d4e6f8a1b3c5d7e9f0a2b4c6d8e0f1a3b5c7d9e1f3a5b7c9d1e3f"
  },
  {
    id: "t-aapl",
    day: "Today",
    lead: { _tag: "stock", symbol: "AAPL" },
    title: "Buying $92.95 of Apple",
    status: { label: "Sending", tone: "pending" },
    at: at(30, 14, 35),
    time: "14:35",
    who: STEADY,
    detail: "About 0.33817 shares at $274.86",
    trade: {
      side: "buy",
      name: "Apple",
      filled: false,
      paid: "$92.95",
      shares: "0.33817 shares",
      price: "$274.86 a share",
      chainlink: "$274.90",
      fairPrice: "0.01% better than Chainlink"
    },
    txHash: null
  },
  {
    id: "w-250",
    day: "Today",
    lead: { _tag: "cash", kind: "withdrawal" },
    title: "Withdrew $250.00",
    status: { label: "On its way", tone: "pending" },
    at: at(30, 11, 20),
    time: "11:20",
    detail: "To 0x91c4…77aE on Base",
    transfer: { type: "Withdrawal", amount: "$250.00 USDC", address: OTHER_ADDRESS, txHash: null }
  },
  {
    id: "t-tsla",
    day: "Yesterday",
    lead: { _tag: "stock", symbol: "TSLA" },
    title: "Sell $200.78 of Tesla",
    status: { label: "Didn't go through", tone: "negative" },
    at: at(29, 16, 2),
    time: "16:02",
    who: DIP,
    detail: "Nothing was sold. Your stocks are where they were.",
    problem: "Base didn't take this trade.",
    trade: {
      side: "sell",
      name: "Tesla",
      filled: false,
      paid: "$200.78",
      shares: "0.5 shares",
      price: "$401.55 a share",
      chainlink: "$402.83",
      fairPrice: "0.32% better than Chainlink"
    },
    txHash: null
  },
  {
    id: "d-2000",
    day: "Yesterday",
    lead: { _tag: "cash", kind: "deposit" },
    title: "Added $2,000.00",
    status: { label: "Arrived", tone: "positive" },
    at: at(29, 9, 14),
    time: "09:14",
    detail: "From 0x91c4…77aE on Base",
    transfer: {
      type: "Deposit",
      amount: "$2,000.00 USDC",
      address: OTHER_ADDRESS,
      txHash: "0x9b2c4d6e8f0a1b3c5d7e9f1a3b5c7d9e0f2a4b6c8d0e1f3a5b7c9d1e3f5a7b9c"
    }
  },
  {
    id: "t-msft",
    day: "Fri 27 Nov",
    lead: { _tag: "stock", symbol: "MSFT" },
    title: "Sold $243.56 of Microsoft",
    status: { label: "Filled", tone: "positive" },
    at: at(27, 19, 48),
    time: "19:48",
    who: STEADY,
    detail: "0.5 shares at $487.12",
    trade: {
      side: "sell",
      name: "Microsoft",
      filled: true,
      paid: "$243.56",
      shares: "0.5 shares",
      price: "$487.12 a share",
      chainlink: "$487.30",
      fairPrice: "0.04% worse than Chainlink"
    },
    txHash: "0x1c3e5a7b9d0f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e0b2d4f6a8c0e1b3d5f7a9c"
  },
  {
    id: "d-500",
    day: "Fri 27 Nov",
    lead: { _tag: "cash", kind: "deposit" },
    title: "Deposit of $500.00",
    status: { label: "Didn't go through", tone: "negative" },
    at: at(27, 10, 3),
    time: "10:03",
    detail: "Nothing arrived.",
    problem: "This deposit didn't land.",
    transfer: { type: "Deposit", amount: "$500.00 USDC", address: ACCOUNT_ADDRESS, txHash: null }
  }
]

/** The period's totals, as the summary strip's tiles say them for each filter. */
export const SUMMARY = {
  all: [
    { label: "Bought", value: "$150.00", detail: "1 buy" },
    { label: "Sold", value: "$243.56", detail: "1 sale" },
    { label: "Added", value: "$2,000.00", detail: "1 deposit" },
    { label: "Withdrew", value: "None", detail: "In this period" }
  ],
  trades: [
    { label: "Bought", value: "$150.00", detail: "1 buy" },
    { label: "Sold", value: "$243.56", detail: "1 sale" }
  ],
  cash: [
    { label: "Added", value: "$2,000.00", detail: "1 deposit" },
    { label: "Withdrew", value: "None", detail: "In this period" }
  ]
} as const
