// Agents' specs for tests on the devnet, as its own tests make them.
import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec, type PolicyEntry } from "@bluechip/domain/policies/AgentSpec"

/**
 * An agent trading NVDA both ways in its pools, up to $500 at once and $10,000 a day, at Chainlink's price within 1%,
 * losing at most $50 a week to prices (an agent that sells needs a loss limit).
 */
export const nvdaAgent = new AgentSpec({
  policies: [
    {
      id: "trade",
      config: {
        stocks: ["NVDA"],
        held: [],
        direction: "both",
        dailyBudget: Usdc.make(10_000_000_000n),
        tradeWhilePaused: true
      }
    },
    { id: "venues", config: { venues: ["pools"] } },
    { id: "tradeSize", config: { maxPerTrade: Usdc.make(500_000_000n), minPerTrade: Usdc.make(1_000_000n) } },
    { id: "fairPrice", config: { collarBps: 100 } },
    { id: "slippageBudget", config: { budgetUsdc: Usdc.make(50_000_000n) } },
    { id: "tradesPerDay", config: { count: 50 } },
    { id: "gasBudget", config: { weiPerDay: 10n ** 17n } }
  ] as ReadonlyArray<PolicyEntry>
})

/** The {@link nvdaAgent}, trading Alphabet beside NVIDIA, so it can switch one into the other. */
export const switchAgent = new AgentSpec({
  policies: nvdaAgent.policies.map((entry) =>
    entry.id === "trade" ? { ...entry, config: { ...entry.config, stocks: ["NVDA", "GOOGL"] } } : entry
  ) as ReadonlyArray<PolicyEntry>
})
