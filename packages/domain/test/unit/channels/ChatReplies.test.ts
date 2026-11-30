import type { Agent } from "@bluechip/domain/agents/Agent"
import { chatAgents, chatPortfolio } from "@bluechip/domain/channels/ChatReplies"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import { assert, describe, it } from "@effect/vitest"

describe("chatPortfolio", () => {
  it("cash and a holding", () => {
    const portfolio = {
      value: 125_500_000n,
      cash: 8_000_000n,
      holdings: [{ symbol: "AAPL", shares: 50_000_000n, value: 117_500_000n }]
    } as unknown as Pick<Portfolio, "value" | "cash" | "holdings">

    assert.strictEqual(
      chatPortfolio(portfolio, (symbol: StockSymbol) => symbol === "AAPL" ? "Apple" : symbol),
      "**Total value: $125.50**\nCash: $8.00\n- Apple: $117.50, 0.5 shares"
    )
  })
})

describe("chatAgents", () => {
  it("each agent on its line, its name escaped", () => {
    const agents = [
      { name: "Jobs Lover", status: "active", paused: false },
      { name: "dip_buyer", status: "active", paused: true },
      { name: "Old one", status: "removed", paused: false }
    ] as ReadonlyArray<Pick<Agent, "name" | "status" | "paused">>

    assert.strictEqual(chatAgents(agents), "**Your agents**\n- Jobs Lover: trading\n- dip\\_buyer: paused")
  })

  it("no agents", () => {
    assert.strictEqual(chatAgents([]), "You have no agents yet. Make one in bluechip, or ask me to draft one.")
  })
})
