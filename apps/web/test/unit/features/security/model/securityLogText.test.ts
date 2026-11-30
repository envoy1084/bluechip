import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { securityLogRow } from "../../../../../src/features/security/model/securityLogText.ts"
import { AGENT_ID, auditEntry } from "../../../../fixtures/auditEntries.ts"

const now = new Date("2026-11-27T10:00:00Z")

const agentNames = (id: string) => id === AGENT_ID ? "Momentum" : undefined

describe("securityLogRow", () => {
  it("a sign-in on the web, from a browser, yesterday in the viewer's zone", () => {
    assert.deepStrictEqual(
      securityLogRow(
        auditEntry({
          action: "auth.signIn",
          summary: "Signed in on Safari on Mac",
          client: { ipHash: "f".repeat(64), userAgent: "Safari" }
        }),
        agentNames,
        now,
        "UTC"
      ),
      {
        summary: "You signed in on Safari on Mac",
        actor: "You",
        via: "on the web",
        device: "Safari",
        at: "Yesterday at 22:03",
        outcome: "allowed",
        icon: "desktop"
      }
    )
  })

  it("the same moment is today, later, in a zone ahead of UTC", () => {
    assert.strictEqual(
      securityLogRow(auditEntry({ action: "auth.signIn", summary: "Signed in" }), agentNames, now, "Asia/Kolkata").at,
      "Today at 03:33"
    )
  })

  it("an older entry is dated", () => {
    assert.strictEqual(
      securityLogRow(
        auditEntry({
          action: "owner.add",
          summary: "iPhone added as an owner",
          at: DateTime.makeUnsafe("2026-11-20T09:41:00Z")
        }),
        agentNames,
        now,
        "UTC"
      ).at,
      "Fri 20 Nov at 09:41"
    )
  })

  it("an agent locked from Telegram, named by its current name", () => {
    assert.deepStrictEqual(
      securityLogRow(
        auditEntry({
          action: "agent.lock",
          summary: "Old name: locked",
          via: "telegram",
          target: { type: "agent", id: AGENT_ID }
        }),
        agentNames,
        now,
        "UTC"
      ),
      {
        summary: "You locked Momentum's rules with Face ID",
        actor: "You",
        via: "in Telegram",
        at: "Yesterday at 22:03",
        outcome: "allowed",
        icon: "agent"
      }
    )
  })

  it("a refused recovery request, with its reason", () => {
    assert.deepStrictEqual(
      securityLogRow(
        auditEntry({
          action: "recovery.request",
          summary: "Recovery requested",
          outcome: "refused",
          reason: "A recovery is already under way"
        }),
        agentNames,
        now,
        "UTC"
      ),
      {
        summary: "Your recovery key tried to recover your account",
        actor: "Your recovery key",
        via: "on the web",
        at: "Yesterday at 22:03",
        outcome: "refused",
        reason: "A recovery is already under way",
        icon: "shield"
      }
    )
  })

  it("bluechip on a schedule says nothing of through what", () => {
    assert.deepStrictEqual(
      securityLogRow(
        auditEntry({
          action: "agent.pause",
          summary: "Momentum: paused",
          target: { type: "agent", id: AGENT_ID },
          actor: "system",
          via: "schedule",
          outcome: "allowed"
        }),
        agentNames,
        now,
        "UTC"
      ),
      {
        summary: "bluechip paused Momentum",
        actor: "bluechip",
        at: "Yesterday at 22:03",
        outcome: "allowed",
        icon: "agent"
      }
    )
  })

  it("an action outside the log's kinds keeps the shield", () => {
    assert.strictEqual(
      securityLogRow(auditEntry({ action: "support.view", summary: "Support looked" }), agentNames, now, "UTC").icon,
      "shield"
    )
  })
})
