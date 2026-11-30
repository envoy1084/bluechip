// Example data for the Stocks page: market times and a quoted trade, in the shape the web app reads. Made up.
import { stockOf } from "../money/examples.ts"

const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 10, 30, hours, minutes))

/** Example market times: today's close, tomorrow's pre-market open, when paused prices move again. */
export const MARKET_TIMES = {
  closesAt: at(21),
  opensAt: new Date(Date.UTC(2026, 11, 1, 9)),
  resumesAt: new Date(Date.UTC(2026, 11, 1, 1))
} as const

export const NVIDIA = stockOf("NVDA")

/** Example quote: $150 of Nvidia, a touch over its market price, as the trade box gets it back. */
export const QUOTE = { usdc: 150, price: 182.52 } as const

/** Quotes come back a touch over the market price, the same for every stock. */
export const quotedPrice = (price: number): number => price * (QUOTE.price / NVIDIA.price)

/** Example: what you hold of Nvidia, and your cash. */
export const HELD_SHARES = 21.4
export const CASH_AVAILABLE = 1497.64
