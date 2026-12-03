// Performance in words: what trades cost beyond the stock, as the portfolio, stock, agent and automation pages say it.
import type { Costs } from "@bluechip/domain/performance/Performance"
import { formatEther } from "@bluechip/domain/policies/Format"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "./amounts.ts"

// Ether is said to 4 decimals, as an agent's gas card says it; less than half of the last one would read as none.
const SMALLEST_SAID = BigInt(50_000_000_000_000)

/**
 * What trades cost beyond the stock, in one sentence, in dollars first: "$0.07 in pool fees and $0.04 of slippage,
 * plus 0.0018 ETH of gas". Gas is paid in ETH and bluechip has no ETH price to turn it into dollars, so it comes
 * last, as itself. Slippage that beat Chainlink's price says so.
 */
export const costsSentence = (costs: Costs): string => {
  const slippage = costs.slippage < BigInt(0) ?
    `${formatMoney(usdcDollars(-costs.slippage))} better than Chainlink` :
    `${formatMoney(usdcDollars(costs.slippage))} of slippage`
  const gas = costs.gasWei === BigInt(0) ?
    "no gas" :
    costs.gasWei < SMALLEST_SAID ?
    "plus under 0.0001 ETH of gas" :
    `plus ${formatEther(costs.gasWei)} of gas`
  const bluechip = costs.bluechipFees === BigInt(0) ?
    "" :
    `, ${formatMoney(usdcDollars(costs.bluechipFees))} in bluechip fees`
  return `${formatMoney(usdcDollars(costs.fees))} in pool fees${bluechip} and ${slippage}, ${gas}`
}

/** Profit or loss as a share of what it cost, in percent; `null` when nothing was paid. */
export const returnPercent = (profit: bigint, cost: bigint): number | null =>
  cost === BigInt(0) ? null : (Number(profit) / Number(cost)) * 100
