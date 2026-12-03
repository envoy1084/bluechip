import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec, type PolicyEntry } from "@bluechip/domain/policies/AgentSpec"
import type { Venue } from "@bluechip/domain/policies/Venues"

/**
 * An agent's spec for the fork suite: the stocks it trades both ways through `venues`, up to $500 at once and
 * `dailyBudget` a day ($10,000 by default), at Chainlink's price within 1% (the guard reads Base's feeds), a weekly
 * loss limit of `slippageBudget` ($1,000 by default, which never binds; it bounds sales and aggregators' routes),
 * plenty of trades and gas a day, and any `rules` after.
 */
export const agentSpec = (options: {
  readonly stocks: ReadonlyArray<string>
  readonly venues: ReadonlyArray<Venue>
  readonly dailyBudget?: bigint
  readonly slippageBudget?: bigint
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
          dailyBudget: Usdc.make(options.dailyBudget ?? 10_000_000_000n),
          tradeWhilePaused: false
        }
      },
      { id: "venues", config: { venues: options.venues } },
      { id: "tradeSize", config: { maxPerTrade: Usdc.make(500_000_000n), minPerTrade: Usdc.make(1_000_000n) } },
      { id: "fairPrice", config: { collarBps: 100 } },
      ...(options.rules ?? []),
      { id: "slippageBudget", config: { budgetUsdc: Usdc.make(options.slippageBudget ?? 1_000_000_000n) } },
      { id: "tradesPerDay", config: { count: 50 } },
      { id: "gasBudget", config: { weiPerDay: 10n ** 17n } }
    ] as ReadonlyArray<PolicyEntry>
  })
