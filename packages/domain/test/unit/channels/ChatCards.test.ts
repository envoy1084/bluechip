import type { Card } from "@bluechip/domain/assistant/Card"
import { chatCard, chatNotification, escapeMarkdown } from "@bluechip/domain/channels/ChatCards"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"

describe("escapeMarkdown", () => {
  it.each([
    { name: "plain words", text: "Tech picker", expected: "Tech picker" },
    { name: "emphasis and code", text: "dip_buyer *2* `x`", expected: "dip\\_buyer \\*2\\* \\`x\\`" },
    { name: "a link and HTML", text: "[click](x) <b>", expected: "\\[click\\](x) \\<b\\>" },
    { name: "a backslash, a strike and a pipe", text: "a\\b ~c~ |d|", expected: "a\\\\b \\~c\\~ \\|d\\|" }
  ])("$name", ({ expected, text }) => {
    assert.strictEqual(escapeMarkdown(text), expected)
  })
})

describe("chatCard", () => {
  const context = {
    stock: (symbol: StockSymbol) => symbol === "AAPL" ? "Apple" : "NVIDIA",
    conversationPath: "/chat/conversation_01"
  }
  it.each(["sending", "confirming", "filled", "blocked", "waiting"])("a trade %s says nothing of its own", (status) => {
    const card = {
      _tag: "Trade",
      id: "card_01",
      intent: { status, decision: null, leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(5_000_000n) } } }
    } as unknown as Card

    assert.strictEqual(chatCard(card, context), undefined)
  })

  it("a trade over its largest trade links to the approval", () => {
    const card = {
      _tag: "Trade",
      id: "card_01",
      intent: {
        status: "needsApproval",
        decision: { _tag: "OverLargestTrade", maxPerTrade: Usdc.make(1_000_000n) },
        leg: { symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(5_000_000n) } }
      }
    } as unknown as Card

    assert.deepStrictEqual(chatCard(card, context), {
      markdown: "**Buy $5.00 of Apple**\nOver its $1 limit, so it needs your approval. Nothing is sent until you " +
        "approve it with Face ID.",
      actions: [{ _tag: "Open", label: "Approve in bluechip", path: "/home?sheet=approvals" }]
    })
  })

  it("a plan of your own trades lists each, for one Face ID", () => {
    const intentOf = (symbol: string) => ({
      status: "awaitingSignature",
      decision: null,
      leg: { symbol, side: "buy", amount: { usdc: Usdc.make(125_000_000n) } }
    })
    const card = {
      _tag: "Approval",
      id: "card_01",
      intent: intentOf("AAPL"),
      request: { together: [{ intent: intentOf("NVDA") }] }
    } as unknown as Card

    assert.deepStrictEqual(chatCard(card, context), {
      markdown: "**2 trades, one Face ID**\n- Buy $125.00 of Apple\n- Buy $125.00 of NVIDIA\nThey go together, all " +
        "or nothing, once you approve them in bluechip.",
      actions: [{ _tag: "Open", label: "Open in bluechip", path: "/chat/conversation_01" }]
    })
  })

  it("a resume of an agent whose name has Markdown in it", () => {
    const reply = chatCard(
      {
        _tag: "AgentControl",
        id: "card_02",
        action: "resume",
        agentId: "agent_01",
        agentName: "dip_buyer",
        status: "pending",
        agents: []
      } as unknown as Card,
      context
    )

    assert.deepStrictEqual(reply, {
      markdown: "Resume **dip\\_buyer**? It trades again inside its rules.",
      actions: [{ _tag: "Answer", cardId: "card_02" }]
    })
  })
})

describe("chatNotification", () => {
  it("a fill opens the agent's history", () => {
    const reply = chatNotification({
      kind: "intentFilled",
      title: "Jobs Lover bought $5.00 of Apple",
      body: "Filled at $234.74 a share: 0.0213 shares for $5.00.",
      link: "/agents/agent_01/history"
    })

    assert.deepStrictEqual(reply, {
      markdown: "**Jobs Lover bought $5.00 of Apple**\nFilled at $234.74 a share: 0.0213 shares for $5.00.",
      actions: [{ _tag: "Open", label: "Open in bluechip", path: "/agents/agent_01/history" }]
    })
  })

  it("a digest of several lines is a list", () => {
    const reply = chatNotification({
      kind: "dailyDigest",
      title: "Your day: 4 updates",
      body: "A judgment held back Apple buy on good tech news, 3 times.\nApple buy on good tech news ran.",
      link: "/home"
    })

    assert.strictEqual(
      reply.markdown,
      "**Your day: 4 updates**\n- A judgment held back Apple buy on good tech news, 3 times.\n" +
        "- Apple buy on good tech news ran."
    )
  })

  it("a run that asks you first is approved in bluechip", () => {
    const reply = chatNotification({
      kind: "automationFired",
      title: "Dip buyer ran",
      body: "Apple fell 5%. It waits for your approval with Face ID.",
      link: "/home?sheet=approvals"
    })

    assert.deepStrictEqual(reply.actions, [{
      _tag: "Open",
      label: "Approve in bluechip",
      path: "/home?sheet=approvals"
    }])
  })

  it("a blocked trade offers Pause all beside its link", () => {
    const reply = chatNotification({
      kind: "intentBlocked",
      title: "A rule stopped Jobs Lover",
      body: "Buy $5.00 of Apple.",
      link: "/agents/agent_01/history"
    })

    assert.deepStrictEqual(reply.actions, [
      { _tag: "Open", label: "Open in bluechip", path: "/agents/agent_01/history" },
      { _tag: "PauseAll" }
    ])
  })

  it("a recovery with no page offers only Cancel recovery", () => {
    const reply = chatNotification({
      kind: "recoveryRequested",
      title: "A recovery of your account started",
      body: "It completes in 48 hours.",
      link: null
    })

    assert.deepStrictEqual(reply.actions, [{ _tag: "CancelRecovery" }])
  })

  it("an automation's own message is escaped", () => {
    const reply = chatNotification({
      kind: "automationMessage",
      title: "Morning note",
      body: "NVDA_up *today*",
      link: "/automations/automation_01"
    })

    assert.strictEqual(reply.markdown, "**Morning note**\nNVDA\\_up \\*today\\*")
  })
})
