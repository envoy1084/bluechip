import { assert, describe, it } from "@effect/vitest"
import { auditIcon, auditSubjectOf, auditTone } from "../../../../../src/features/audit/model/auditKinds.ts"

describe("auditSubjectOf", () => {
  it.each(
    [
      { action: "intent.filled", expected: "intent" },
      { action: "recoveryKey.add", expected: "recoveryKey" }
    ]
  )("$action: $expected", ({ action, expected }) => {
    assert.strictEqual(auditSubjectOf({ action }), expected)
  })
})

describe("auditIcon", () => {
  it.each(
    [
      { action: "intent.filled", expected: "chart-line" },
      { action: "agent.lock", expected: "agent" },
      { action: "automation.created", expected: "zap" },
      { action: "withdrawal.send", expected: "wallet" },
      { action: "auth.signIn", expected: "desktop" },
      { action: "owner.add", expected: "key" },
      { action: "recoveryKey.add", expected: "fingerprint" },
      { action: "recovery.request", expected: "shield" },
      { action: "channel.link", expected: "chat" },
      { action: "account.create", expected: "user" },
      { action: "override.set", expected: "scales" },
      { action: "plan.assigned", expected: "receipt" },
      { action: "support.view", expected: "eye" },
      { action: "export.create", expected: "activity" }
    ]
  )("$action: $expected", ({ action, expected }) => {
    assert.strictEqual(auditIcon({ action }), expected)
  })
})

describe("auditTone", () => {
  it.each(
    [
      { action: "intent.filled", outcome: "allowed", expected: "gain" },
      { action: "intent.needsApproval", outcome: "allowed", expected: "warn" },
      { action: "intent.awaitingSignature", outcome: "allowed", expected: "warn" },
      { action: "intent.blocked", outcome: "refused", expected: "loss" },
      { action: "intent.failed", outcome: "failed", expected: "loss" },
      { action: "agent.lock", outcome: "allowed", expected: "gain" },
      { action: "agent.revoke", outcome: "allowed", expected: "loss" },
      { action: "owner.add", outcome: "allowed", expected: "gain" },
      { action: "owner.remove", outcome: "allowed", expected: "loss" },
      { action: "recoveryKey.add", outcome: "allowed", expected: "gain" },
      { action: "recoveryKey.remove", outcome: "allowed", expected: "loss" },
      { action: "recovery.request", outcome: "allowed", expected: "warn" },
      { action: "recovery.complete", outcome: "allowed", expected: "warn" },
      { action: "channel.link", outcome: "allowed", expected: "gain" },
      { action: "support.view", outcome: "allowed", expected: "warn" },
      { action: "agent.pause", outcome: "allowed", expected: "plain" }
    ] as const
  )("$action, $outcome: $expected", ({ action, expected, outcome }) => {
    assert.strictEqual(auditTone({ action, outcome }), expected)
  })
})
