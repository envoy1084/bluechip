import type { AgentId, IntentId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { digestOf, notificationOfIntent, notificationOfTransfer } from "@bluechip/domain/notifications/Drafts"
import { assert, describe, it } from "@effect/vitest"

describe("notificationOfIntent", () => {
  const names = { agent: "Jobs Lover", stock: (symbol: StockSymbol) => symbol === "AAPL" ? "Apple" : "NVIDIA" }

  it.each<{
    readonly name: string
    readonly intent: Pick<Intent, "id" | "agentId" | "source" | "status" | "leg" | "decision">
    readonly fill?: { readonly usdc: bigint; readonly shares: bigint }
    readonly expected: { readonly title: string; readonly body: string; readonly link: string | null }
  }>([
    {
      name: "an agent's buy filled, with its fill",
      intent: {
        id: "intent_01" as IntentId,
        agentId: "agent_01" as AgentId,
        source: "channel",
        status: "filled",
        leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(5_000_000n) } },
        decision: null
      },
      fill: { usdc: 5_000_000n, shares: 2_130_000n },
      expected: {
        title: "Jobs Lover bought $5.00 of Apple",
        body: "Filled at $234.74 a share: 0.0213 shares for $5.00.",
        link: "/agents/agent_01/history"
      }
    },
    {
      name: "an agent's sell by shares filled, with its fill",
      intent: {
        id: "intent_02" as IntentId,
        agentId: "agent_01" as AgentId,
        source: "automation",
        status: "filled",
        leg: { symbol: "AAPL", side: "sell", amount: { shares: Shares.make(50_000_000n) } },
        decision: null
      },
      fill: { usdc: 117_500_000n, shares: 50_000_000n },
      expected: {
        title: "Jobs Lover sold 0.5 shares of Apple",
        body: "Filled at $235.00 a share: 0.5 shares for $117.50.",
        link: "/agents/agent_01/history"
      }
    },
    {
      name: "a fill not known yet",
      intent: {
        id: "intent_03" as IntentId,
        agentId: "agent_01" as AgentId,
        source: "channel",
        status: "filled",
        leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(5_000_000n) } },
        decision: null
      },
      expected: { title: "Jobs Lover bought $5.00 of Apple", body: "It filled.", link: "/agents/agent_01/history" }
    },
    {
      name: "a switch filled",
      intent: {
        id: "intent_04" as IntentId,
        agentId: "agent_01" as AgentId,
        source: "automation",
        status: "filled",
        leg: { symbol: "AAPL", side: "switch", to: "NVDA", amount: { shares: Shares.make(100_000_000n) } },
        decision: null
      },
      expected: {
        title: "Jobs Lover switched 1 share of Apple to NVIDIA",
        body: "It filled.",
        link: "/agents/agent_01/history"
      }
    },
    {
      name: "an agent's trade over its largest trade",
      intent: {
        id: "intent_05" as IntentId,
        agentId: "agent_01" as AgentId,
        source: "channel",
        status: "needsApproval",
        leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(150_000_000n) } },
        decision: { _tag: "OverLargestTrade", maxPerTrade: Usdc.make(100_000_000n) }
      },
      expected: {
        title: "Jobs Lover needs your approval",
        body: "Buy $150.00 of NVIDIA. Over its $100 limit, so it needs your approval. Approve or decline it with " +
          "Face ID.",
        link: "/approvals"
      }
    }
  ])("$name", ({ expected, fill, intent }) => {
    const draft = notificationOfIntent(intent as Intent, names, fill)

    assert.deepStrictEqual(
      draft === undefined ? undefined : { title: draft.title, body: draft.body, link: draft.link },
      expected
    )
  })

  it("the assistant's trade for you filled, linking to Activity", () => {
    const draft = notificationOfIntent(
      {
        id: "intent_06" as IntentId,
        agentId: null,
        source: "channel",
        status: "filled",
        leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(5_000_000n) } },
        decision: null
      } as Intent,
      { ...names, agent: null }
    )

    assert.deepStrictEqual(draft?.link, "/activity")
  })
})

describe("digestOf", () => {
  it("no notifications", () => {
    assert.strictEqual(digestOf("2026-11-26", []), undefined)
  })

  it("one notification", () => {
    const draft = digestOf("2026-11-26", [{ title: "Apple buy on good tech news ran" }])

    assert.deepStrictEqual({ title: draft?.title, body: draft?.body }, {
      title: "Your day: 1 update",
      body: "Apple buy on good tech news ran."
    })
  })

  it("repeats counted on one line, in the order they first came", () => {
    const draft = digestOf("2026-11-26", [
      { title: "A judgment held back Apple buy on good tech news" },
      { title: "Apple buy on good tech news ran" },
      { title: "A judgment held back Apple buy on good tech news" },
      { title: "A judgment held back Apple buy on good tech news" }
    ])

    assert.deepStrictEqual({ title: draft?.title, body: draft?.body }, {
      title: "Your day: 4 updates",
      body: "A judgment held back Apple buy on good tech news, 3 times.\nApple buy on good tech news ran."
    })
  })

  it("more than 8 different lines", () => {
    const draft = digestOf(
      "2026-11-26",
      ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"].map((letter) => ({ title: `Update ${letter}` }))
    )

    assert.strictEqual(
      draft?.body,
      [
        "Update A.",
        "Update B.",
        "Update C.",
        "Update D.",
        "Update E.",
        "Update F.",
        "Update G.",
        "Update H.",
        "And 2 more in bluechip."
      ].join("\n")
    )
  })

  it("keyed by its day", () => {
    assert.strictEqual(digestOf("2026-11-26", [{ title: "Update A" }])?.dedupeKey, "dailyDigest:2026-11-26")
  })
})

describe("notificationOfTransfer", () => {
  const deposit = {
    id: "0xabc:0",
    kind: "deposit",
    status: "confirmed",
    asset: "USDC",
    amount: Usdc.make(20_000_000n)
  } as const

  it.each(
    [
      {
        name: "a deposit from a sender with a name",
        from: "bob.bchip.eth",
        body: "From bob.bchip.eth. It's in your account, ready to trade."
      },
      { name: "a deposit from a sender without one", from: null, body: "It's in your account, ready to trade." }
    ] as const
  )("$name", ({ body, from }) => {
    const draft = notificationOfTransfer(deposit, () => "", { from })

    assert.deepStrictEqual([draft?.title, draft?.body], ["$20.00 of USDC arrived", body])
  })
})
