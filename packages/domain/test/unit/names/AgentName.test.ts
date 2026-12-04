import { agentLabel, agentRecords, checkAgent, rulesProse } from "@bluechip/domain/names/AgentName"
import { assert, describe, it } from "@effect/vitest"

describe("rulesProse", () => {
  it.each(
    [
      { name: "none: empty", sentences: [], expected: "" },
      { name: "one without a stop: ended", sentences: ["Buy and sell NVIDIA"], expected: "Buy and sell NVIDIA." },
      {
        name: "several: sentences, each ended",
        sentences: ["Buy and sell NVIDIA", "Spend up to $500 a day"],
        expected: "Buy and sell NVIDIA. Spend up to $500 a day."
      },
      { name: "one already ended: kept", sentences: ["Buys Apple."], expected: "Buys Apple." },
      { name: "blank ones: left out", sentences: [" Buy Apple ", "  "], expected: "Buy Apple." }
    ] as const
  )("$name", ({ expected, sentences }) => {
    assert.strictEqual(rulesProse(sentences), expected)
  })
})

describe("agentLabel", () => {
  it.each(
    [
      { name: "a plain name", agentName: "Momentum", taken: [], expected: "momentum.alice" },
      {
        name: "spaces and symbols: hyphens",
        agentName: "Big Tech & Chips!",
        taken: [],
        expected: "big-tech-chips.alice"
      },
      { name: "accents folded", agentName: "Café", taken: [], expected: "cafe.alice" },
      { name: "nothing left: agent", agentName: "!!!", taken: [], expected: "agent.alice" },
      { name: "a staff word: agent", agentName: "Support bot", taken: [], expected: "agent.alice" },
      { name: "taken: numbered", agentName: "Momentum", taken: ["momentum.alice"], expected: "momentum-2.alice" },
      {
        name: "taken twice: the next number",
        agentName: "Momentum",
        taken: ["momentum.alice", "momentum-2.alice"],
        expected: "momentum-3.alice"
      },
      { name: "longer than a label: cut", agentName: "a".repeat(70), taken: [], expected: `${"a".repeat(63)}.alice` }
    ] as const
  )("$name", ({ agentName, expected, taken }) => {
    assert.strictEqual(agentLabel(agentName, "alice", new Set(taken)), expected)
  })
})

describe("agentRecords", () => {
  it("every record, from the agent's facts", () => {
    const records = agentRecords({
      label: "momentum.alice",
      accountName: "alice.bchip.eth",
      accountAddress: "0x00000000000000000000000000000000000000aa",
      sessionKey: "0x00000000000000000000000000000000000000bb",
      chainId: 8453,
      permissionId: "0x11",
      config: "0x22",
      terms: "0x33",
      guard: "0x44",
      rules: "v0",
      status: "active",
      lockedUntil: "2027-03-04T00:00:00.000Z",
      siteUrl: "https://bluechip.markets",
      artUrl: "https://api.bluechip.markets",
      artSeed: "0x00000000000000000000000000000000000000aa-2",
      published: null
    })

    assert.deepStrictEqual(records, {
      "bluechip.kind": "agent",
      "bluechip.account": "alice.bchip.eth",
      "bluechip.accountAddress": "0x00000000000000000000000000000000000000aa",
      "bluechip.sessionKey": "0x00000000000000000000000000000000000000bb",
      "bluechip.chain": "8453",
      "bluechip.permission": "0x11",
      "bluechip.config": "0x22",
      "bluechip.terms": "0x33",
      "bluechip.guard": "0x44",
      "bluechip.rules": "v0",
      "bluechip.status": "active",
      "bluechip.lockedUntil": "2027-03-04T00:00:00.000Z",
      url: "https://bluechip.markets/agent/momentum.alice",
      avatar: "https://api.bluechip.markets/art/butterfly/0x00000000000000000000000000000000000000aa-2.png",
      header: "https://api.bluechip.markets/art/header/0x00000000000000000000000000000000000000aa-2.png",
      description: "An agent on bluechip, trading within rules Base enforces."
    })
  })
})

describe("agentRecords, public", () => {
  it("its rules in words, its spec's address and its template, the first sentence as its description", () => {
    const records = agentRecords({
      label: "momentum.alice",
      accountName: "alice.bchip.eth",
      accountAddress: "0x00000000000000000000000000000000000000aa",
      sessionKey: "0x00000000000000000000000000000000000000bb",
      chainId: 8453,
      permissionId: "0x11",
      config: "0x22",
      terms: "0x33",
      guard: "0x44",
      rules: "v0",
      status: "active",
      lockedUntil: "2027-03-04T00:00:00.000Z",
      siteUrl: "https://bluechip.markets",
      artUrl: "https://api.bluechip.markets",
      artSeed: "0x00000000000000000000000000000000000000aa-2",
      published: { sentences: ["Buys and sells Nvidia.", "Spends at most $500 a day."], template: "stockPicker" }
    })

    assert.deepStrictEqual(
      [
        records["description"],
        records["bluechip.public"],
        records["bluechip.summary"],
        records["bluechip.spec"],
        records["bluechip.template"]
      ],
      [
        "Buys and sells Nvidia.",
        "1",
        "Buys and sells Nvidia. Spends at most $500 a day.",
        "https://api.bluechip.markets/api/public/agents/momentum.alice/spec",
        "stockPicker"
      ]
    )
  })
})

describe("checkAgent", () => {
  it.each(
    [
      {
        name: "both match, in any case",
        claimed: { config: "0xAB", terms: "0xcd" },
        onchain: { config: "0xab", terms: "0xCD" },
        expected: { status: "verified", mismatch: null }
      },
      {
        name: "another configuration",
        claimed: { config: "0xab", terms: "0xcd" },
        onchain: { config: "0xff", terms: "0xcd" },
        expected: { status: "mismatch", mismatch: "config" }
      },
      {
        name: "other terms",
        claimed: { config: "0xab", terms: "0xcd" },
        onchain: { config: "0xab", terms: "0xff" },
        expected: { status: "mismatch", mismatch: "terms" }
      },
      {
        name: "the chain didn't answer",
        claimed: { config: "0xab", terms: "0xcd" },
        onchain: { config: null, terms: null },
        expected: { status: "unreadable", mismatch: null }
      },
      {
        name: "a record missing",
        claimed: { config: null, terms: "0xcd" },
        onchain: { config: "0xab", terms: "0xcd" },
        expected: { status: "unreadable", mismatch: null }
      }
    ] as const
  )("$name", ({ claimed, expected, onchain }) => {
    assert.deepStrictEqual(checkAgent(claimed, onchain), expected)
  })
})
