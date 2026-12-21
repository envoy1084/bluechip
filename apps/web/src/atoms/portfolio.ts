import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient, liveReactivityKey, portfolioReactivityKey } from "../lib/api/client.ts"
import { livePricesAtom } from "../lib/api/events.ts"
import { revalue } from "../lib/livePortfolio.ts"

const reactivityKeys = [portfolioReactivityKey, liveReactivityKey]

/** The portfolio as the server last valued it; refresh it to read the account's balances again. */
export const fetchedPortfolioAtom = BluechipApiClient.query("portfolio", "portfolio", { reactivityKeys })

/** The signed-in user's cash and holdings at live market prices; refetched when their balances change. */
export const portfolioAtom = Atom.make((get) =>
  AsyncResult.map(get(fetchedPortfolioAtom), (portfolio) => revalue(portfolio, get(livePricesAtom)))
)

/** The portfolio's value every 4 hours over the last 30 days, ending now. */
export const portfolioHistoryAtom = BluechipApiClient.query("portfolio", "history", { reactivityKeys })

/** The latest withdrawals, newest first. */
export const withdrawalsAtom = BluechipApiClient.query("transfers", "list", {
  query: { pageSize: 10 },
  reactivityKeys
})
