import type { AgentId, AutomationId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { agentsNeed } from "../../../../../../src/features/home/model/needs/agentNeeds.ts"
import { approvalsNeed } from "../../../../../../src/features/home/model/needs/approvalsNeed.ts"
import { automationsNeed } from "../../../../../../src/features/home/model/needs/automationsNeed.ts"
import { idleCashNeed } from "../../../../../../src/features/home/model/needs/cashNeed.ts"
import { claimNameNeed } from "../../../../../../src/features/home/model/needs/nameNeed.ts"
import type { NeedsFacts } from "../../../../../../src/features/home/model/needs/need.ts"
import { recoveryKeyNeed } from "../../../../../../src/features/home/model/needs/recoveryNeeds.ts"
import { needsYou } from "../../../../../../src/features/home/model/needsYou.ts"

const now = new Date("2026-11-30T10:00:00Z")
const at = (iso: string) => DateTime.makeUnsafe(iso)
const KEEPER = "agent_keeper" as AgentId
const PICKER = "agent_picker" as AgentId

// Settled in, no agents, no cash, a recovery key, a name: nothing needs you.
const calm: NeedsFacts = {
  approvals: [],
  agents: [],
  automations: [],
  recovery: { key: {} as never, request: null },
  cash: BigInt(0),
  settled: true,
  hasName: true,
  dismissed: []
}
const active = (id: AgentId, name: string, lockedUntil: string | null) => ({
  id,
  name,
  status: "active" as const,
  paused: false,
  lockedUntil: lockedUntil === null ? null : at(lockedUntil)
})

describe("approvalsNeed", () => {
  it("none waiting: nothing", () => {
    assert.deepStrictEqual(approvalsNeed(calm, now), [])
  })

  it("two from one agent, the first expiring in 22 h", () => {
    const facts = {
      ...calm,
      agents: [active(KEEPER, "Index keeper", "2027-02-01T00:00:00Z")],
      approvals: [
        { agentId: KEEPER, expiresAt: at("2026-12-01T08:00:00Z") },
        { agentId: KEEPER, expiresAt: at("2026-12-01T09:00:00Z") }
      ]
    }

    assert.deepStrictEqual(approvalsNeed(facts, now), [{
      key: "approvals",
      tone: "warn",
      title: "2 trades wait for your approval",
      detail: "From Index keeper. The first expires in 22 h.",
      action: { _tag: "approvals" },
      actionLabel: "Review"
    }])
  })

  it("one expiring within the hour: urgent", () => {
    const facts = { ...calm, approvals: [{ agentId: null, expiresAt: at("2026-11-30T10:40:00Z") }] }

    assert.deepStrictEqual(approvalsNeed(facts, now).map((need) => [need.tone, need.detail]), [
      ["urgent", "It expires in 40 min."]
    ])
  })
})

describe("automationsNeed", () => {
  const automation = (id: string, name: string, attention: string | null) => ({
    automation: { id: id as AutomationId, name },
    attention
  })

  it("one: by name, with why", () => {
    assert.deepStrictEqual(automationsNeed([automation("a1", "Weekly Apple", "Its agent ran out.")]), [{
      key: "automations",
      tone: "warn",
      title: "Weekly Apple needs attention",
      detail: "Its agent ran out.",
      action: { _tag: "automation", automationId: "a1" as AutomationId },
      actionLabel: "Review"
    }])
  })

  it("several: how many, and their names", () => {
    const needs = automationsNeed([
      automation("a1", "Weekly Apple", "Its agent ran out."),
      automation("a2", "Keep the mix", null),
      automation("a3", "Dip buyer", "It failed twice.")
    ])

    assert.deepStrictEqual(needs.map((need) => [need.title, need.detail]), [
      ["2 automations need attention", "Weekly Apple and Dip buyer."]
    ])
  })
})

describe("agentsNeed", () => {
  it("ran out, by name", () => {
    const facts = { ...calm, agents: [{ ...active(KEEPER, "Index keeper", null), status: "expired" as const }] }

    assert.deepStrictEqual(agentsNeed(facts, now).map((need) => [need.key, need.title, need.actionLabel]), [
      ["ranOut", "Index keeper ran out", "Renew"]
    ])
  })

  it("rules ending in 2 days", () => {
    const facts = { ...calm, agents: [active(PICKER, "Tech picker", "2026-12-02T10:00:00Z")] }

    assert.deepStrictEqual(agentsNeed(facts, now).map((need) => [need.key, need.tone, need.title]), [
      ["endingSoon", "info", "Tech picker's rules end in 2 days"]
    ])
  })

  it("rules ending in 4 days: nothing yet", () => {
    const facts = { ...calm, agents: [active(PICKER, "Tech picker", "2026-12-04T10:00:00Z")] }

    assert.deepStrictEqual(agentsNeed(facts, now), [])
  })

  it("two drafts once settled in", () => {
    const draft = (id: AgentId, name: string) => ({ ...active(id, name, null), status: "draft" as const })
    const facts = { ...calm, agents: [draft(KEEPER, "Index keeper"), draft(PICKER, "Tech picker")] }

    assert.deepStrictEqual(agentsNeed(facts, now).map((need) => [need.title, need.detail, need.action]), [
      ["2 drafts aren't trading yet", "Index keeper and Tech picker.", { _tag: "agents" }]
    ])
  })
})

describe("idleCashNeed", () => {
  it.each([
    { name: "$10 and no agents: start one", cash: BigInt(10_000_000), agents: [], expected: ["New agent"] },
    { name: "under $10: nothing", cash: BigInt(9_999_999), agents: [], expected: [] },
    {
      name: "an agent that can trade it: nothing",
      cash: BigInt(500_000_000),
      agents: [active(KEEPER, "Index keeper", "2027-02-01T00:00:00Z")],
      expected: []
    },
    {
      name: "only a paused agent: resume one",
      cash: BigInt(500_000_000),
      agents: [{ ...active(KEEPER, "Index keeper", "2027-02-01T00:00:00Z"), paused: true }],
      expected: ["Agents"]
    }
  ])("$name", ({ agents, cash, expected }) => {
    assert.deepStrictEqual(idleCashNeed({ ...calm, cash, agents }, now).map((need) => need.actionLabel), expected)
  })
})

describe("recoveryKeyNeed", () => {
  it("settled in without a key: add one", () => {
    assert.deepStrictEqual(
      recoveryKeyNeed({ ...calm, recovery: { key: null, request: null } }).map((need) => need.title),
      [
        "Add a recovery key"
      ]
    )
  })

  it("not settled in yet: the checklist says it", () => {
    assert.deepStrictEqual(recoveryKeyNeed({ ...calm, settled: false, recovery: { key: null, request: null } }), [])
  })
})

describe("claimNameNeed", () => {
  it("no name: claim one in Settings", () => {
    assert.deepStrictEqual(claimNameNeed({ ...calm, hasName: false }), [{
      key: "claimName",
      tone: "info",
      title: "Claim your name",
      detail: "A name like alice.bchip.eth points to your account, so people can send to it instead of an address.",
      action: { _tag: "name" },
      actionLabel: "Pick a name"
    }])
  })

  it("not settled in yet: still offered", () => {
    assert.deepStrictEqual(claimNameNeed({ ...calm, settled: false, hasName: false }).map((need) => need.key), [
      "claimName"
    ])
  })

  it("a name: nothing", () => {
    assert.deepStrictEqual(claimNameNeed(calm), [])
  })

  it("not known yet: nothing", () => {
    assert.deepStrictEqual(claimNameNeed({ ...calm, hasName: null }), [])
  })
})

describe("needsYou", () => {
  it("the most pressing first", () => {
    const facts = {
      ...calm,
      recovery: { key: null, request: null },
      approvals: [{ agentId: null, expiresAt: at("2026-12-01T08:00:00Z") }]
    }

    assert.deepStrictEqual(needsYou(facts, now, "UTC").map((need) => need.key), ["approvals", "recoveryKey"])
  })

  it("the recovery key's suggestion dismissed: it stays gone, and the approvals still show", () => {
    const facts = {
      ...calm,
      recovery: { key: null, request: null },
      approvals: [{ agentId: null, expiresAt: at("2026-12-01T08:00:00Z") }],
      dismissed: ["recoveryKey" as const]
    }

    assert.deepStrictEqual(needsYou(facts, now, "UTC").map((need) => need.key), ["approvals"])
  })

  it("the name's suggestion dismissed: it stays gone", () => {
    assert.deepStrictEqual(needsYou({ ...calm, hasName: false, dismissed: ["claimName"] }, now, "UTC"), [])
  })
})
