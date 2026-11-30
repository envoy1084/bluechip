import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import {
  auditChanges,
  auditExactTime,
  auditIds,
  auditRecord,
  auditSubject,
  auditWhen
} from "../../../../../src/features/audit/model/auditDetails.ts"
import { AGENT_ID, auditEntry, ENTRY_ID } from "../../../../fixtures/auditEntries.ts"

const agentNames = (id: string) => id === AGENT_ID ? "Momentum" : undefined

describe("auditWhen", () => {
  it.each(
    [
      { now: "2026-11-26T22:03:20Z", expected: "Just now" },
      { now: "2026-11-27T22:03:16Z", expected: "22:03" }
    ]
  )("seen at $now: $expected", ({ expected, now }) => {
    assert.strictEqual(auditWhen(DateTime.makeUnsafe("2026-11-26T22:03:15Z"), new Date(now), "UTC"), expected)
  })
})

describe("auditExactTime", () => {
  it.each(
    [
      { timeZone: "UTC", expected: "Thu 26 Nov 2026, 22:03:15" },
      { timeZone: "Asia/Kolkata", expected: "Fri 27 Nov 2026, 03:33:15" }
    ]
  )("in $timeZone", ({ expected, timeZone }) => {
    assert.strictEqual(auditExactTime(DateTime.makeUnsafe("2026-11-26T22:03:15Z"), timeZone), expected)
  })
})

describe("auditRecord", () => {
  it("allowed in the app: when and through what", () => {
    assert.deepStrictEqual(auditRecord(auditEntry({ action: "agent.lock", summary: "" }), "UTC"), [
      { label: "When", value: "Thu 26 Nov 2026, 22:03:15" },
      { label: "Through", value: "The app" }
    ])
  })

  it("refused on a schedule, with a reason and a browser", () => {
    assert.deepStrictEqual(
      auditRecord(
        auditEntry({
          action: "intent.blocked",
          summary: "",
          via: "schedule",
          outcome: "refused",
          reason: "Over its daily budget",
          client: { ipHash: "abc", userAgent: "Safari" }
        }),
        "UTC"
      ),
      [
        { label: "When", value: "Thu 26 Nov 2026, 22:03:15" },
        { label: "Through", value: "bluechip, on its own" },
        { label: "Outcome", value: "Refused" },
        { label: "Reason", value: "Over its daily budget" },
        { label: "Browser", value: "Safari" }
      ]
    )
  })

  it.each(
    [
      { via: "telegram", expected: "Telegram" },
      { via: "assistant", expected: "The assistant" },
      { via: "api", expected: "The API" },
      { via: "admin", expected: "bluechip's admin console" }
    ] as const
  )("through $via", ({ expected, via }) => {
    assert.deepStrictEqual(auditRecord(auditEntry({ action: "a.b", summary: "", via }), "UTC")[1], {
      label: "Through",
      value: expected
    })
  })

  it("failed", () => {
    assert.deepStrictEqual(auditRecord(auditEntry({ action: "a.b", summary: "", outcome: "failed" }), "UTC")[2], {
      label: "Outcome",
      value: "Failed"
    })
  })
})

describe("auditIds", () => {
  it("no target: the entry's own", () => {
    assert.deepStrictEqual(auditIds(auditEntry({ action: "account.create", summary: "" })), [
      { label: "Entry", id: ENTRY_ID }
    ])
  })

  it("an agent's trade: the entry, the trade and the agent", () => {
    assert.deepStrictEqual(
      auditIds(
        auditEntry({
          action: "intent.sending",
          summary: "",
          actor: "agent",
          actorId: AGENT_ID,
          target: { type: "intent", id: "intent_1" }
        })
      ),
      [{ label: "Entry", id: ENTRY_ID }, { label: "Trade", id: "intent_1" }, { label: "Agent", id: AGENT_ID }]
    )
  })

  it("a target the app doesn't name: a subject", () => {
    assert.deepStrictEqual(
      auditIds(auditEntry({ action: "a.b", summary: "", target: { type: "thing", id: "t" } }))[1],
      {
        label: "Subject",
        id: "t"
      }
    )
  })
})

describe("auditChanges", () => {
  it.each(
    [
      { changes: null, expected: null },
      { changes: {}, expected: null },
      { changes: { key: "agents.max", value: 10 }, expected: "{\n  \"key\": \"agents.max\",\n  \"value\": 10\n}" }
    ]
  )("$changes", ({ changes, expected }) => {
    assert.strictEqual(auditChanges(auditEntry({ action: "a.b", summary: "", changes })), expected)
  })
})

describe("auditSubject", () => {
  it.each(
    [
      { type: "intent", actor: "user", summary: "", expected: { _tag: "Trade", agentId: null, label: "Trade" } },
      {
        type: "intent",
        actor: "agent",
        summary: "",
        expected: { _tag: "Trade", agentId: AGENT_ID, label: "Momentum's trade" }
      },
      {
        type: "agent",
        actor: "user",
        summary: "Old name: lock",
        expected: { _tag: "Agent", agentId: "id_1", label: "Old name" }
      },
      {
        type: "automation",
        actor: "user",
        summary: "Buy the dip: created",
        expected: { _tag: "Automation", automationId: "id_1", label: "Buy the dip" }
      },
      { type: "passkey", actor: "user", summary: "", expected: { _tag: "Security", label: "Passkeys" } },
      { type: "recoveryKey", actor: "user", summary: "", expected: { _tag: "Security", label: "Recovery" } },
      { type: "recovery", actor: "user", summary: "", expected: { _tag: "Security", label: "Recovery" } },
      { type: "session", actor: "user", summary: "", expected: { _tag: "Security", label: "Devices" } },
      { type: "channelLink", actor: "user", summary: "", expected: { _tag: "Chats", label: "Telegram" } },
      { type: "transfer", actor: "user", summary: "", expected: { _tag: "Portfolio", label: "Portfolio" } },
      { type: "entitlement", actor: "admin", summary: "", expected: { _tag: "Settings", label: "Your plan" } },
      { type: "plan", actor: "admin", summary: "", expected: { _tag: "Settings", label: "Your plan" } },
      { type: "user", actor: "support", summary: "", expected: undefined }
    ] as const
  )("a $type", ({ actor, expected, summary, type }) => {
    assert.deepStrictEqual(
      auditSubject(
        auditEntry({ action: "a.b", summary, actor, actorId: AGENT_ID, target: { type, id: "id_1" } }),
        agentNames
      ),
      expected
    )
  })

  it("an agent by its current name", () => {
    assert.deepStrictEqual(
      auditSubject(
        auditEntry({ action: "agent.lock", summary: "Old name: lock", target: { type: "agent", id: AGENT_ID } }),
        agentNames
      ),
      { _tag: "Agent", agentId: AGENT_ID, label: "Momentum" }
    )
  })

  it("no target: nothing to link", () => {
    assert.strictEqual(auditSubject(auditEntry({ action: "account.create", summary: "" })), undefined)
  })
})
