import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec, type PolicyEntry } from "@bluechip/domain/policies/AgentSpec"
import type { Venue } from "@bluechip/domain/policies/Venues"

/**
 * An agent's spec for the devnet's tests: the stocks it trades both ways through `venues`, up to `maxPerTrade` at once
 * (USDC units) and $10,000 a day, at Chainlink's price within 1%, trading while markets are closed, with a weekly loss
 * limit that never binds (it bounds sales and aggregators' routes), plenty of trades and gas a day, and any `rules`
 * after.
 */
export const agentSpec = (options: {
  readonly stocks: ReadonlyArray<string>
  readonly venues: ReadonlyArray<Venue>
  readonly maxPerTrade?: bigint
  readonly rules?: ReadonlyArray<PolicyEntry>
}): AgentSpec =>
  new AgentSpec({
    policies: [
      {
        id: "trade",
        config: {
          stocks: options.stocks,
          held: [],
          direction: "both",
          dailyBudget: Usdc.make(10_000_000_000n),
          tradeWhilePaused: true
        }
      },
      { id: "venues", config: { venues: options.venues } },
      {
        id: "tradeSize",
        config: { maxPerTrade: Usdc.make(options.maxPerTrade ?? 500_000_000n), minPerTrade: Usdc.make(1_000_000n) }
      },
      { id: "fairPrice", config: { collarBps: 100 } },
      ...(options.rules ?? []),
      ...(options.rules?.some((rule) => rule.id === "slippageBudget") ?
        [] :
        [{ id: "slippageBudget", config: { budgetUsdc: Usdc.make(1_000_000_000n) } }]),
      { id: "tradesPerDay", config: { count: 50 } },
      { id: "gasBudget", config: { weiPerDay: 10n ** 17n } }
    ] as ReadonlyArray<PolicyEntry>
  })
