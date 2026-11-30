// What bluechip has switched off, as the app frame's banners tell it (from `GET /api/system/status`), and a trade
// stopped by a switch, as its decision line says it.
import type { SystemStatus } from "@bluechip/domain/api/SystemApi"
import type { Decision } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { SwitchName } from "@bluechip/domain/plans/Switches"
import type { SwitchedPart } from "@bluechip/ui/bluechip/switch-banner"

/** One banner: what's off, the stocks' names when trading is off for some only, and why. */
export interface SwitchNotice {
  readonly part: SwitchedPart
  readonly stocks: ReadonlyArray<string>
  readonly reason: string | null
}

// Trading first: it's what people ask about; the bot last.
const ORDER: ReadonlyArray<SwitchName> = ["trading", "sponsorship", "automations", "assistant", "telegram"]

/**
 * The banners `status` calls for, most important first: nothing when everything is on. A slow bundler isn't told
 * while every trade is paused anyway.
 */
export const switchNotices = (
  status: SystemStatus,
  nameOf: (symbol: StockSymbol) => string
): ReadonlyArray<SwitchNotice> => {
  const off = [...status.off].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
  const notices = off.map((part): SwitchNotice =>
    part.name === "trading" && part.stocks.length > 0 ?
      { part: "stocks", stocks: part.stocks.map(nameOf), reason: part.reason } :
      { part: part.name, stocks: [], reason: part.reason }
  )

  const allTradingOff = notices.some((notice) => notice.part === "trading")
  return status.bundlerHealthy || allTradingOff ?
    notices :
    [...notices, { part: "bundler", stocks: [], reason: null }]
}

/** Why a trade a switch stopped wasn't sent: "bluechip has paused trading for now. Nvidia's price feed is late." */
export const switchedReason = (decision: Extract<Decision, { _tag: "Switched" }>): string => {
  const reason = decision.reason.trim()
  return `bluechip has paused trading for now.${reason === "" ? "" : ` ${reason.replace(/([^.!?])$/u, "$1.")}`}`
}

/** A trade a switch stopped, as a decision line says it: "Not sent: bluechip has paused trading for now. …" */
export const switchedText = (decision: Extract<Decision, { _tag: "Switched" }>): string =>
  `Not sent: ${switchedReason(decision)}`
