// The weekly slippage budget in dollars: what bluechip proposes for the agent's trading (1% of a week of it, from the
// spec check), and whether a new agent's budget still follows that proposal.
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { SpecCheck } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { slippageBudget } from "@bluechip/domain/policies/SlippageBudget"
import { withConfig } from "@bluechip/domain/policies/SpecEdits"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "../../../lib/amounts.ts"

/** Dollars to the cent, whole ones without them: "$17.50", "$15". */
export const budgetDollars = (units: bigint): string => formatMoney(usdcDollars(units)).replace(/\.00$/u, "")

/** The line under the budget: the proposal and why, or that the budget is it. */
export const proposalLine = (budget: bigint, slippage: SpecCheck["slippage"]): string =>
  budget === slippage.proposed ?
    "What bluechip proposes: 1% of a week of its trading." :
    `bluechip proposes ${budgetDollars(slippage.proposed)}, 1% of a week of its trading.`

/** `spec` with its budget at the proposal, or `null` when it has no budget or already holds it. */
export const withProposedBudget = (spec: AgentSpec, slippage: SpecCheck["slippage"]): AgentSpec | null => {
  const config = configOf(spec.policies, slippageBudget)
  if (config === undefined || config.budgetUsdc === slippage.proposed) return null
  return withConfig(spec, "slippageBudget", { budgetUsdc: slippage.proposed })
}

/**
 * Whether going from `before` to `after` set the budget by hand: a new amount for a budget it had. Switching it on or
 * off, or adding it with an aggregator, sets no amount of its own.
 */
export const budgetSetByHand = (before: AgentSpec, after: AgentSpec): boolean => {
  const old = configOf(before.policies, slippageBudget)
  const next = configOf(after.policies, slippageBudget)
  return old !== undefined && next !== undefined && old.budgetUsdc !== next.budgetUsdc
}
