// Share limits as their editor changes them: one per stock the agent trades, in its order, each the most shares it may
// move at once and in a day. A limit typed only one way holds both ways, since a day's is never under one operation's.
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Shares } from "@bluechip/domain/market/Units"
import type { ShareLimit } from "@bluechip/domain/policies/UnitLimits"

/** One side of a stock's limit, as typed: `null` clears it. */
export type ShareLimitPatch = Partial<Readonly<Record<"perOperation" | "perDay", Shares | null>>>

/** The limits with `symbol`'s changed by `patch`, in the order of the stocks it trades; a limit with neither goes. */
export const withShareLimit = (
  limits: ReadonlyArray<ShareLimit>,
  symbols: ReadonlyArray<StockSymbol>,
  symbol: StockSymbol,
  patch: ShareLimitPatch
): ReadonlyArray<ShareLimit> =>
  symbols.flatMap((each): ReadonlyArray<ShareLimit> => {
    const current = limits.find((limit) => limit.symbol === each)
    if (each !== symbol) return current === undefined ? [] : [current]

    const perOperation = patch.perOperation === undefined ? current?.perOperation ?? null : patch.perOperation
    const perDay = patch.perDay === undefined ? current?.perDay ?? null : patch.perDay
    if (perOperation === null && perDay === null) return []
    return [{ symbol: each, perOperation: perOperation ?? perDay!, perDay: perDay ?? perOperation! }]
  })
