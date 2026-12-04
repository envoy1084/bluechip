// The preview world's market slice: the market's prices and settings, and the account's money, trades, intents and
// transfers, made up from the cast (see `market/` for each part).
import { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Cast } from "./cast.ts"
import { makeHistory } from "./market/history.ts"
import type { MarketSlice } from "./market/model.ts"
import { livePrices, makePriceBook } from "./market/prices.ts"
import { routeOfTrade } from "./market/routes.ts"
import { addStories } from "./market/stories.ts"

export type { MarketSlice } from "./market/model.ts"

// Every intent sent before the tab opened carries the route its trade went out with.
const routeHistory = (market: MarketSlice) => {
  for (const record of market.intents) {
    const trade = market.trades.find((candidate) => candidate.trade.id === record.intent.tradeId)?.trade
    const plan = trade === undefined ? null : routeOfTrade(market, trade, record.intent.leg)
    if (plan === null) continue
    record.plan = plan
    record.intent = new Intent({ ...record.intent, route: plan.route })
  }
}

export const makeMarket = (cast: Cast, now: Date): MarketSlice => {
  const at = now.getTime()
  const book = makePriceBook(cast, at)
  const prices = livePrices("mixed", at)
  const history = makeHistory(cast, at, book, prices)

  const market: MarketSlice = {
    session: "regular",
    feeds: "live",
    move: "mixed",
    apart: "none",
    missingPrice: false,
    ticking: true,
    signedTrades: "filled",
    book,
    prices,
    cash: BigInt(Math.round(cast.cash * 1_000_000)),
    holdings: new Map<StockSymbol, bigint>(
      cast.holdings.map((holding) => [holding.symbol, BigInt(Math.round(holding.shares * 100_000_000))])
    ),
    trades: history.trades,
    intents: history.intents,
    transfers: history.transfers,
    adjustments: [],
    requests: new Map(),
    lanes: new Map(cast.agents.map((agent, index) => [agent.id, index + 1])),
    nextId: history.nextId
  }

  addStories({ cast, market }, at)
  routeHistory(market)
  return market
}
