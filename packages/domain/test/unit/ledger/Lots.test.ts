import { type LotEntry, replay } from "@bluechip/domain/ledger/Lots"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"

const yours: LotEntry = {
  _tag: "Open",
  source: "yours",
  agentId: null,
  shares: Shares.make(10n),
  cost: Usdc.make(1_000n),
  at: 1,
  flagged: false
}
const agents: LotEntry = {
  _tag: "Open",
  source: "agents",
  agentId: "agent_a",
  shares: Shares.make(10n),
  cost: Usdc.make(2_000n),
  at: 2,
  flagged: false
}

describe("replay", () => {
  it.each(
    [
      {
        name: "an agent's sale: its own lot closed, though yours is older",
        sale: { agentId: "agent_a", shares: 10n, proceeds: 1_500n },
        expected: [{ lot: "agents", agentId: "agent_a", openedBy: "agent_a", shares: 10n, realised: -500n }]
      },
      {
        name: "your sale: your own lot closed, though the agent's is open",
        sale: { agentId: null, shares: 10n, proceeds: 1_500n },
        expected: [{ lot: "yours", agentId: null, openedBy: null, shares: 10n, realised: 500n }]
      },
      {
        name: "an agent selling more than it bought: its own lot first, then the oldest of yours",
        sale: { agentId: "agent_a", shares: 15n, proceeds: 2_250n },
        expected: [
          { lot: "agents", agentId: "agent_a", openedBy: "agent_a", shares: 10n, realised: -500n },
          { lot: "yours", agentId: "agent_a", openedBy: null, shares: 5n, realised: 250n }
        ]
      }
    ] as const
  )("$name", ({ expected, sale }) => {
    const { closings } = replay([yours, agents, {
      _tag: "Close",
      source: "sale",
      agentId: sale.agentId,
      shares: Shares.make(sale.shares),
      proceeds: Usdc.make(sale.proceeds),
      at: 3,
      flagged: false
    }])

    assert.deepStrictEqual<unknown>(
      closings.map(({ agentId, lot, openedBy, realised, shares }) => ({ lot, agentId, openedBy, shares, realised })),
      expected
    )
  })
})
