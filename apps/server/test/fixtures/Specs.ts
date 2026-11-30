// Agents' specs for tests on the devnet, as its own tests make them.
import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec, type PolicyEntry } from "@bluechip/domain/policies/AgentSpec"

/** An agent trading NVDA both ways in its pool, up to $500 a trade and $10,000 a day, at Chainlink's price within 1%. */
export const nvdaAgent = new AgentSpec({
  policies: [
    { id: "trade", config: { stocks: ["NVDA"], direction: "both", dailyBudget: Usdc.make(10_000_000_000n) } },
    { id: "venues", config: { venues: ["single"] } },
    { id: "tradeSize", config: { maxPerTrade: Usdc.make(500_000_000n), minPerTrade: Usdc.make(1_000_000n) } },
    { id: "fairPrice", config: { collarBps: 100, tradeWhilePaused: true } },
    { id: "tradesPerDay", config: { count: 50 } },
    { id: "gasBudget", config: { weiPerDay: 10n ** 17n } }
  ] as ReadonlyArray<PolicyEntry>
})
