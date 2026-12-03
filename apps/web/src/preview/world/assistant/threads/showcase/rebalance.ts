// "Rebalance my portfolio": a rebalance is one transaction, its sale first so its cash pays for the buys: planned with
// the mix before and after, on its way, filled. A bigger one buys more than the agent may spend at once, so it goes in
// two, the second waiting for your approval. Then a plan with nothing to trade, and one that couldn't be planned.
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { getPortfolio } from "../../accountReads.ts"
import { agentFor } from "../../cards.ts"
import { tradeCard, type TradeOutcome } from "../../cards/tradeCards.ts"
import { fails, say, shows, type ThreadContext, type Turn } from "../../rounds.ts"

type Leg = readonly [symbol: StockSymbol, trade: { readonly sellShares: number } | { readonly dollars: number }]

export const rebalancing = ({ mint, conversation }: ThreadContext): ReadonlyArray<Turn> => {
  const keeper = agentFor(mint, mint.cast.agents.find((candidate) => candidate.template === "rebalancer") ?? null)
  const rebalance = (
    you: string,
    lead: string,
    plan: { readonly id: string; readonly legs: ReadonlyArray<readonly [Leg, TradeOutcome, wave: number]> },
    withMix = false
  ): Turn => ({
    you,
    rounds: [[
      ...(withMix ? [getPortfolio(mint)] : []),
      say(lead),
      shows(
        mint,
        "proposeRebalance",
        { agentId: keeper.id, reason: "Back to the mix." },
        plan.legs.map(([[symbol, trade], outcome, wave]) =>
          tradeCard(mint, keeper, outcome, {
            symbol,
            ...trade,
            hoursAgo: conversation.hoursAgo,
            batch: { id: plan.id, wave }
          })
        )
      )
    ]]
  })

  const amazon: Leg = ["AMZN", { sellShares: 0.4 }]
  const microsoft: Leg = ["MSFT", { dollars: 50 }]
  const nvidia: Leg = ["NVDA", { dollars: 30 }]
  const one = (outcome: TradeOutcome) => ({
    id: "mix-1",
    legs: [[amazon, outcome, 0], [microsoft, outcome, 0], [nvidia, outcome, 0]] as const
  })

  const apple: Leg = ["AAPL", { sellShares: 1.2 }]
  const bigMicrosoft: Leg = ["MSFT", { dollars: 90 }]
  const bigNvidia: Leg = ["NVDA", { dollars: 640 }]
  const two = (first: TradeOutcome, second: TradeOutcome) => ({
    id: "mix-2",
    legs: [[apple, first, 0], [bigMicrosoft, first, 0], [bigNvidia, second, 1]] as const
  })

  return [
    rebalance(
      `Rebalance ${keeper.name}`,
      "One transaction: it sells some Amazon first, and that cash buys Microsoft and Nvidia.",
      one("sending"),
      true
    ),
    rebalance("Is it done?", "Confirming on Base, usually a few seconds.", one("confirming")),
    rebalance("And now?", "All three filled together. Your mix is back on target.", one("sent")),
    rebalance(
      "I added $1,000. Rebalance again",
      "This buys more than it may spend in one go, so it goes in two: Apple and Microsoft now, then Nvidia, which is " +
        "over what it may trade at once and waits for your approval.",
      two("confirming", "asking"),
      true
    ),
    rebalance("I approved Nvidia", "Both filled. Your mix is back on target.", two("sent", "sent")),
    {
      you: "Rebalance once more",
      rounds: [[
        shows(mint, "proposeRebalance", { agentId: keeper.id, reason: "Back to the mix." }, []),
        say("Nothing has drifted far enough, so there's nothing to trade.")
      ]]
    },
    {
      you: "Rebalance my Weekly buyer",
      rounds: [[
        fails(mint, "proposeRebalance", { agentId: keeper.id }, "It isn't a rebalancer."),
        say("Only a rebalancer keeps a target mix. Want me to draft one with your current mix as its target?")
      ]]
    }
  ]
}
