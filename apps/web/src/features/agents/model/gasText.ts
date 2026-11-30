// Gas on an agent's page: what its trades have paid, and the account's sponsored gas this month, which every agent's
// trades draw on as the account's gas setting says.
import type { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { formatEther } from "@bluechip/domain/policies/Format"
import { formatDate, formatMoney } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { GAS_MODE_WORDS } from "../../../lib/gasWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"

// Ether is said to 4 decimals; less than half of the last one would read as none.
const SMALLEST_SAID = BigInt(50_000_000_000_000)

/** What its trades have paid in gas, in ether: "0.0004 ETH over its trades", or that it has paid none. */
export const paidLine = (gasWei: bigint): string => {
  if (gasWei === BigInt(0)) return "None paid yet."
  return gasWei < SMALLEST_SAID ? "Under 0.0001 ETH over its trades." : `${formatEther(gasWei)} over its trades.`
}

/** This month's sponsored gas: "$1.20 of $5.00, resets Tue 1 Dec". */
export const sponsoredLine = (setting: GasSetting, timeZone = localTimeZone()): string => {
  const { limitUsd, resetsAt, usedUsd } = setting.sponsored
  const resets = formatDate(DateTime.toDateUtc(resetsAt), { timeZone, time: false })
  return `${formatMoney(usedUsd)} of ${formatMoney(limitUsd)}, resets ${resets}.`
}

/** Who pays it now, from the setting: "Sponsored, then your cash". */
export const modeLine = (setting: GasSetting): string => GAS_MODE_WORDS[setting.mode]
