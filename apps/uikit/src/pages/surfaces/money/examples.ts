// Example market data shared by the Money pages (home, portfolio, stocks, activity, funding). Every number is made up,
// shaped like what the server sends the web app, so the screens read like real ones.
import type { PortfolioPoint, PortfolioRange } from "@bluechip/ui/bluechip/portfolio-chart"
import { formatDate, formatTime } from "@bluechip/ui/lib/format"

/** The example's "now": a Monday afternoon in New York, the market open. */
export const NOW = new Date(Date.UTC(2026, 10, 30, 15, 42))

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Example: the account's address on Base, and an address cash came from or went to. */
export const ACCOUNT_ADDRESS = "0x7a3F9C41b2E08d5A6c1F4e9B03D7a2C58e61B9d4"
export const OTHER_ADDRESS = "0x91c4E7d2A0b3f5C68e19D4a7B2c0E5f31d8a77aE"
export const PAYMENT_REQUEST =
  `ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=${ACCOUNT_ADDRESS}`

/** Example stock as the stocks list and a stock's page read it: its price, its 24-hour move, Chainlink's price. */
export interface ExampleStock {
  readonly symbol: string
  readonly name: string
  readonly price: number
  /** The 24-hour change, in percent. */
  readonly change: number
  readonly chainlink: number
}

export const STOCKS: ReadonlyArray<ExampleStock> = [
  { symbol: "NVDA", name: "Nvidia", price: 182.41, change: 2.31, chainlink: 182.36 },
  { symbol: "AAPL", name: "Apple", price: 274.86, change: -0.42, chainlink: 274.9 },
  { symbol: "MSFT", name: "Microsoft", price: 487.12, change: 0.88, chainlink: 487.02 },
  { symbol: "GOOGL", name: "Alphabet", price: 318.2, change: 1.05, chainlink: 317.31 },
  { symbol: "AMZN", name: "Amazon", price: 233.74, change: -1.18, chainlink: 233.7 },
  { symbol: "META", name: "Meta", price: 648.3, change: 0.12, chainlink: 648.27 },
  { symbol: "TSLA", name: "Tesla", price: 401.55, change: -3.12, chainlink: 402.83 },
  { symbol: "CRCL", name: "Circle", price: 82.14, change: 4.6, chainlink: 82.11 },
  { symbol: "MSTR", name: "Strategy", price: 178.9, change: -2.04, chainlink: 178.86 },
  { symbol: "INTC", name: "Intel", price: 40.12, change: 0.35, chainlink: 40.12 },
  { symbol: "SNDK", name: "Sandisk", price: 214.6, change: 1.72, chainlink: 214.52 }
]

export const stockOf = (symbol: string): ExampleStock => STOCKS.find((stock) => stock.symbol === symbol) ?? STOCKS[0]!

/** How far the market price is from Chainlink's, in percent. */
export const gapOf = (stock: ExampleStock): number => ((stock.price - stock.chainlink) / stock.chainlink) * 100

/** A made-up but repeatable walk from `start` to `end` over `count` points, the same for the same seed. */
export const walk = (seed: string, count: number, start: number, end: number, volatility: number): Array<number> => {
  let state = [...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7)
  const random = () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 4_294_967_296 - 0.5
  }

  const values: Array<number> = []
  let drift = 0
  for (let index = 0; index < count; index++) {
    drift += random() * volatility
    const along = count === 1 ? 1 : index / (count - 1)
    values.push(start + (end - start) * along + drift * Math.sin(Math.PI * along))
  }
  return values
}

/** A stock's past day, for its sparkline: from its price 24 hours ago to now. */
export const dayOf = (stock: ExampleStock): Array<number> =>
  walk(`day-${stock.symbol}`, 32, stock.price / (1 + stock.change / 100), stock.price, stock.price * 0.006)

const weekday = (at: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" }).format(at)
const dayMonth = (at: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(at)

const points = (values: ReadonlyArray<number>, step: number, timed: boolean): Array<PortfolioPoint> =>
  values.map((value, index) => {
    const at = new Date(NOW.getTime() - (values.length - 1 - index) * step)
    return timed ?
      { value, label: formatDate(at), tick: `${weekday(at)} ${formatTime(at)}` } :
      { value, label: formatDate(at, { time: false }), tick: dayMonth(at) }
  })

/** A stock's price chart, 1D to All, as its page draws it: the day ends at the price the page heads with. */
export const priceRanges = (stock: ExampleStock): ReadonlyArray<PortfolioRange> => {
  const opened = stock.price / (1 + stock.change / 100)
  const day = points(walk(`1d-${stock.symbol}`, 40, opened, stock.price, stock.price * 0.004), 36 * 60_000, true)

  return [
    {
      id: "1D",
      description: "Past day",
      points: day,
      change: { percent: stock.change, amount: stock.price - opened }
    },
    {
      id: "1W",
      description: "Past week",
      points: points(
        walk(`1w-${stock.symbol}`, 28, stock.price * 0.97, stock.price, stock.price * 0.01),
        6 * HOUR,
        true
      )
    },
    {
      id: "1M",
      description: "Past month",
      points: points(walk(`1m-${stock.symbol}`, 30, stock.price * 0.91, stock.price, stock.price * 0.02), DAY, false)
    },
    {
      id: "All",
      description: "Since bluechip lists it",
      points: points(
        walk(`all-${stock.symbol}`, 60, stock.price * 0.74, stock.price, stock.price * 0.03),
        3 * DAY,
        false
      )
    }
  ]
}

/** The portfolio's value: a snapshot every 4 hours, the past week then the past 30 days, ending at `value`. */
export const valueRanges = (value: number): ReadonlyArray<PortfolioRange> => {
  const month = walk("portfolio-value", 180, value * 0.82, value, value * 0.012)
  const plotted = points(month, 4 * HOUR, false)
  return [
    { id: "1W", description: "Past week", points: plotted.slice(-42) },
    { id: "1M", description: "Past 30 days", points: plotted }
  ]
}

/** Each day's profit and loss since the first trade: the past 30 days, then all of it, ending at `total`. */
export const profitRanges = (total: number): ReadonlyArray<PortfolioRange> => {
  const all = points(walk("portfolio-profit", 64, 0, total, Math.abs(total) * 0.08 + 20), DAY, false)
  return [
    { id: "1M", description: "Past 30 days", points: all.slice(-30) },
    { id: "All", description: "Since your first trade", points: all }
  ]
}

/** Example holding: shares of a stock at its example price. */
export interface ExampleHolding {
  readonly stock: ExampleStock
  readonly shares: number
  readonly value: number
  /** Share of your money, in percent. */
  readonly weight: number
  /** Today's move of the holding, in dollars. */
  readonly dayChange: number
}

const HELD: ReadonlyArray<readonly [symbol: string, shares: number]> = [
  ["NVDA", 21.4],
  ["AAPL", 11.2],
  ["MSFT", 5.1],
  ["GOOGL", 6],
  ["TSLA", 4.3]
]

/** Example: the cash in the account, in dollars. */
export const CASH = 1497.64

const values = HELD.map(([symbol, shares]) => ({
  stock: stockOf(symbol),
  shares,
  value: stockOf(symbol).price * shares
}))

/** Example: everything the account has, holdings and cash. */
export const TOTAL = values.reduce((sum, held) => sum + held.value, 0) + CASH

export const HOLDINGS: ReadonlyArray<ExampleHolding> = values.map((held) => ({
  ...held,
  weight: (held.value / TOTAL) * 100,
  dayChange: held.value - held.value / (1 + held.stock.change / 100)
}))

/** Example: today's move of the whole account, in dollars and in percent. */
export const DAY_CHANGE = HOLDINGS.reduce((sum, held) => sum + held.dayChange, 0)
export const DAY_CHANGE_PERCENT = (DAY_CHANGE / (TOTAL - DAY_CHANGE)) * 100
