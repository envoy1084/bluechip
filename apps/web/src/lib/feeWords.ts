// bluechip's fee on a trade in words: its rate and what it takes, as a filled trade's route says it.
import type { Usdc } from "@bluechip/domain/market/Units"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"
import { feeRateText } from "./planOffers.ts"

/** A route's fee, as the server prices it: its rate and its amount. */
export interface RouteFee {
  readonly bps: number
  readonly usdc: Usdc
}

/** A fee's amount: "$0.15", or "Under $0.01" for less than a cent. */
export const feeAmountText = (usdc: bigint): string =>
  usdc > BigInt(0) && usdc < BigInt(10_000) ? "Under $0.01" : formatMoney(usdcDollars(usdc))

/** A fee in a line: "0.30%, $0.15". */
export const feeText = (fee: RouteFee): string => `${feeRateText(fee.bps)}, ${feeAmountText(fee.usdc)}`
