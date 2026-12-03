// bluechip's fee on a trade in words: its rate and what it takes, as a trade's review before Face ID and a filled
// trade's route say it.
import type { Usdc } from "@bluechip/domain/market/Units"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"
import { feeRateText } from "./planOffers.ts"

/** A route's fee, as the server prices it: its rate and its amount. */
export interface RouteFee {
  readonly bps: number
  readonly usdc: Usdc
}

/** `FeeRow`'s props: the rate and amount, a shimmer while the trade routes, or the rate alone. */
export interface FeeLine {
  readonly state: "ready" | "loading" | "rate"
  readonly rate: string
  readonly amount?: string
}

/** A fee's amount: "$0.15", or "Under $0.01" for less than a cent. */
export const feeAmountText = (usdc: bigint): string =>
  usdc > BigInt(0) && usdc < BigInt(10_000) ? "Under $0.01" : formatMoney(usdcDollars(usdc))

/** A fee in a line: "0.30%, $0.15". */
export const feeText = (fee: RouteFee): string => `${feeRateText(fee.bps)}, ${feeAmountText(fee.usdc)}`

/**
 * The fee line for a trade being reviewed: its route's fee once routed, a shimmer while it routes, the plan's rate
 * (`planBps`) alone when the route couldn't be read; `null` when neither is known.
 */
export const feeLineOf = (fee: RouteFee | "loading" | "failed", planBps: number | null): FeeLine | null => {
  if (fee === "loading") return { state: "loading", rate: planBps === null ? "" : feeRateText(planBps) }
  if (fee === "failed") return planBps === null ? null : { state: "rate", rate: feeRateText(planBps) }
  return { state: "ready", rate: feeRateText(fee.bps), amount: feeAmountText(fee.usdc) }
}
