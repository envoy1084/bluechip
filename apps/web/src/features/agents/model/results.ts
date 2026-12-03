// An agent's results in words and numbers: what its trades cost against what they moved, and what it made this week.
import type { Costs, PnlPoint } from "@bluechip/domain/performance/Performance"

/**
 * What trades cost in dollars (pool fees, bluechip's fees and slippage; slippage that beat Chainlink takes some back),
 * and as a share of
 * what they moved, in percent: `null` when nothing moved.
 */
export const costShare = (
  performance: { readonly costs: Costs; readonly bought: bigint; readonly sold: bigint }
): { readonly dollars: bigint; readonly percent: number | null } => {
  const dollars = performance.costs.fees + performance.costs.bluechipFees + performance.costs.slippage
  const moved = performance.bought + performance.sold
  return { dollars, percent: moved === BigInt(0) ? null : (Number(dollars) / Number(moved)) * 100 }
}

/**
 * What it made or lost over the last 7 days, from its daily series (oldest first): its total today less its total a
 * week ago, or all of it when it started within the week. `null` before it has any.
 */
export const weekContribution = (
  series: ReadonlyArray<Pick<PnlPoint, "day" | "total">>,
  now: Date
): bigint | null => {
  const latest = series.at(-1)
  if (latest === undefined) return null

  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10)
  const before = series.findLast((point) => point.day <= weekAgo)
  return latest.total - (before?.total ?? BigInt(0))
}
