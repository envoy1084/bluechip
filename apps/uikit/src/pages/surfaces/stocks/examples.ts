// Example data for the Stocks page: market times and a quoted trade, in the shape the web app reads. Made up.
import { NOW, stockOf } from "../money/examples.ts"

const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 10, 30, hours, minutes))

/** Example market times: today's close, tomorrow's pre-market open, when paused prices move again. */
export const MARKET_TIMES = {
  closesAt: at(21),
  opensAt: new Date(Date.UTC(2026, 11, 1, 9)),
  resumesAt: new Date(Date.UTC(2026, 11, 1, 1)),
  lastClose: at(21).getTime() - 3 * 86_400_000
} as const

/** Example: when Chainlink's price was last written, a minute before now. */
export const CHAINLINK_UPDATED = new Date(NOW.getTime() - 60_000)

export const NVIDIA = stockOf("NVDA")

/** Example quote: $150 of Nvidia, as the trade box gets it back. */
export const QUOTE = {
  side: "buy",
  usdc: 150,
  price: 182.52,
  shares: 0.82183,
  minimumOut: 0.81772,
  /** Within the fair-price check: under 1% from Chainlink. */
  gapPercent: 0.09
} as const

/** Example: what you hold of Nvidia, and your cash. */
export const HELD_SHARES = 21.4
export const CASH_AVAILABLE = 1497.64
