import { assert, describe, it } from "@effect/vitest"
import { actorLabel, describeAudit, matchesAuditSearch } from "../../../src/lib/auditText.ts"
import { AGENT_ID, auditEntry } from "../../fixtures/auditEntries.ts"

const agentNames = (id: string) => id === AGENT_ID ? "Momentum" : undefined

describe("describeAudit", () => {
  it.each(
    [
      { status: "proposed", expected: "A buy of Nvidia was proposed" },
      { status: "deciding", expected: "A buy of Nvidia was checked against its rules" },
      { status: "waiting", expected: "A buy of Nvidia is waiting" },
      { status: "needsApproval", expected: "A buy of Nvidia needs your approval" },
      { status: "awaitingSignature", expected: "A buy of Nvidia is waiting for your Face ID" },
      { status: "sending", expected: "A buy of Nvidia was sent" },
      { status: "confirming", expected: "A buy of Nvidia is confirming" },
      { status: "filled", expected: "A buy of Nvidia filled" },
      { status: "failed", expected: "A buy of Nvidia failed" },
      { status: "blocked", expected: "A rule stopped a buy of Nvidia" },
      { status: "declined", expected: "You declined a buy of Nvidia" },
      { status: "expired", expected: "A buy of Nvidia expired" },
      { status: "cancelled", expected: "A buy of Nvidia was cancelled" },
      { status: "settling", expected: "A buy of Nvidia changed" }
    ]
  )("a trade $status", ({ expected, status }) => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: `intent.${status}`, summary: `Buy of Nvidia: ${status}` })),
      expected
    )
  })

  it.each(
    [
      {
        action: "agent.lock",
        outcome: "refused",
        summary: "Momentum: lock",
        expected: "You tried to lock Momentum's rules"
      },
      {
        action: "agent.change",
        outcome: "failed",
        summary: "Momentum: change",
        expected: "You tried to change Momentum's rules"
      },
      {
        action: "agent.renew",
        outcome: "refused",
        summary: "Momentum: renew",
        expected: "You tried to renew Momentum's key"
      },
      {
        action: "agent.revoke",
        outcome: "failed",
        summary: "Momentum: revoke",
        expected: "You tried to remove Momentum"
      },
      {
        action: "agent.pause",
        outcome: "refused",
        summary: "Momentum: pause",
        expected: "You tried to pause Momentum"
      },
      {
        action: "agent.resume",
        outcome: "refused",
        summary: "Momentum: resume",
        expected: "You tried to resume Momentum"
      },
      {
        action: "auth.signIn",
        outcome: "refused",
        summary: "Signed in on Safari on Mac",
        expected: "Someone tried to sign in on Safari on Mac"
      },
      {
        action: "owner.add",
        outcome: "refused",
        summary: "YubiKey added as an owner",
        expected: "Someone tried to add a passkey"
      },
      {
        action: "owner.remove",
        outcome: "refused",
        summary: "YubiKey removed as an owner",
        expected: "Someone tried to remove YubiKey"
      },
      {
        action: "recoveryKey.add",
        outcome: "failed",
        summary: "YubiKey set up for recovery",
        expected: "Someone tried to set up a recovery key"
      },
      {
        action: "recoveryKey.remove",
        outcome: "refused",
        summary: "YubiKey removed",
        expected: "Someone tried to remove your recovery key"
      },
      {
        action: "recovery.request",
        outcome: "refused",
        summary: "Recovery asked",
        expected: "Someone tried to recover your account with your recovery key"
      },
      {
        action: "recovery.cancel",
        outcome: "failed",
        summary: "Recovery cancelled",
        expected: "Someone tried to cancel a recovery"
      },
      {
        action: "automation.created",
        outcome: "refused",
        summary: "Dip buyer: created",
        expected: "You tried to make the automation Dip buyer"
      },
      {
        action: "withdrawal.send",
        outcome: "failed",
        summary: "Withdrew $50.00 of USDC",
        expected: "You tried to withdraw $50.00 to another wallet"
      },
      {
        action: "channel.link",
        outcome: "refused",
        summary: "Telegram linked",
        expected: "You tried to link Telegram"
      },
      { action: "export.create", outcome: "refused", summary: "Export asked for", expected: "Tried: Export asked for" }
    ] as const
  )("$action $outcome is told as an attempt", ({ action, expected, outcome, summary }) => {
    assert.strictEqual(describeAudit(auditEntry({ action, outcome, summary }), agentNames), expected)
  })

  it("bluechip's refused pause of an agent", () => {
    assert.strictEqual(
      describeAudit(
        auditEntry({ action: "agent.pause", actor: "system", outcome: "refused", summary: "Momentum: pause" })
      ),
      "bluechip tried to pause Momentum"
    )
  })

  it.each(
    [
      { summary: "Sale of Apple: filled", expected: "A sale of Apple filled" },
      { summary: "Switch of Tesla: filled", expected: "A switch out of Tesla filled" },
      { summary: "Something else", expected: "A trade filled" }
    ]
  )("a trade summarised as $summary", ({ expected, summary }) => {
    assert.strictEqual(describeAudit(auditEntry({ action: "intent.filled", summary })), expected)
  })

  it.each(
    [
      { verb: "lock", expected: "You locked Momentum's rules with Face ID" },
      { verb: "change", expected: "You changed Momentum's rules with Face ID" },
      { verb: "renew", expected: "You renewed Momentum's key with Face ID" },
      { verb: "revoke", expected: "You removed Momentum" },
      { verb: "pause", expected: "You paused Momentum" },
      { verb: "resume", expected: "You resumed Momentum" },
      { verb: "expire", expected: "Momentum's key expired" }
    ]
  )("an agent's $verb", ({ expected, verb }) => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: `agent.${verb}`, summary: `Momentum: ${verb}` })),
      expected
    )
  })

  it("an agent paused by bluechip", () => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: "agent.pause", actor: "system", summary: "Momentum: pause" })),
      "bluechip paused Momentum"
    )
  })

  it("an agent renamed since: its current name", () => {
    assert.strictEqual(
      describeAudit(
        auditEntry({ action: "agent.lock", summary: "Old name: lock", target: { type: "agent", id: AGENT_ID } }),
        agentNames
      ),
      "You locked Momentum's rules with Face ID"
    )
  })

  it("an agent action the app doesn't know: the server's summary", () => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: "agent.retire", summary: "Momentum: retire" })),
      "Momentum: retire"
    )
  })

  it.each(
    [
      { action: "account.create", summary: "Account created", expected: "You opened your account" },
      {
        action: "auth.signIn",
        summary: "Signed in on Safari on iPhone",
        expected: "You signed in on Safari on iPhone"
      },
      {
        action: "auth.signIn",
        summary: "Signed in with a recovery key on Chrome on Mac",
        expected: "Someone signed in with your recovery key on Chrome on Mac"
      },
      { action: "auth.signOut", summary: "Chrome on Mac signed out", expected: "Chrome on Mac was signed out" },
      {
        action: "owner.add",
        summary: "iCloud Keychain on Mac added as an owner",
        expected: "iCloud Keychain on Mac became one of your passkeys"
      },
      {
        action: "owner.remove",
        summary: "iCloud Keychain on Mac removed as an owner",
        expected: "iCloud Keychain on Mac was removed from your passkeys"
      },
      {
        action: "recoveryKey.add",
        summary: "YubiKey set up for recovery",
        expected: "YubiKey became your recovery key"
      },
      { action: "recoveryKey.remove", summary: "YubiKey removed", expected: "YubiKey stopped being your recovery key" },
      {
        action: "recovery.request",
        summary: "A recovery key asked to replace your passkeys",
        expected: "Your recovery key asked to recover your account"
      },
      {
        action: "recovery.complete",
        summary: "Your passkeys were replaced by recovery",
        expected: "Your account was recovered with your recovery key"
      },
      { action: "recovery.cancel", summary: "A recovery was cancelled", expected: "A recovery was cancelled" },
      {
        action: "automation.created",
        summary: "Buy the dip: created",
        expected: "You made the automation Buy the dip"
      },
      {
        action: "automation.deleted",
        summary: "Buy the dip: deleted",
        expected: "You deleted the automation Buy the dip"
      },
      {
        action: "withdrawal.send",
        summary: "Withdrew $50.00 of USDC",
        expected: "You withdrew $50.00 to another wallet"
      },
      { action: "channel.link", summary: "Telegram linked", expected: "You linked Telegram" },
      { action: "channel.unlink", summary: "Telegram unlinked", expected: "You unlinked Telegram" },
      { action: "plan.assigned", summary: "Moved to free", expected: "bluechip moved you to another plan" },
      {
        action: "support.view",
        summary: "Support opened this account's history.",
        expected: "bluechip support looked at your history"
      },
      { action: "export.create", summary: "Exported your history", expected: "Exported your history" }
    ]
  )("$action: $expected", ({ action, expected, summary }) => {
    assert.strictEqual(describeAudit(auditEntry({ action, summary })), expected)
  })

  it("a device signing in with a summary the app can't read: a device", () => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: "auth.signIn", summary: "Signed in" })),
      "You signed in on a device"
    )
  })

  it("Telegram unlinked because the bot was blocked", () => {
    assert.strictEqual(
      describeAudit(
        auditEntry({ action: "channel.unlink", summary: "Telegram unlinked: the bot was blocked", reason: "blocked" })
      ),
      "Telegram was unlinked when the bot was blocked"
    )
  })

  it("moved to a plan: by its name", () => {
    assert.strictEqual(
      describeAudit(
        auditEntry({ action: "plan.assigned", summary: "Moved to free", target: { type: "plan", id: "free@1" } })
      ),
      "bluechip moved you to the Free plan"
    )
  })

  it.each(
    [
      { key: "agents.max", value: 10, expected: "bluechip set your agents to 10" },
      { key: "gas.sponsoredUsdPerMonth", value: 5, expected: "bluechip set your sponsored gas to $5.00" },
      { key: "automations.minInterval", value: 300, expected: "bluechip set your time between runs to 5 minutes" },
      { key: "automations.minInterval", value: 90, expected: "bluechip set your time between runs to 90 seconds" },
      { key: "history.chatRetentionDays", value: 30, expected: "bluechip set your chat history to 30 days" },
      { key: "gas.modes", value: ["usdc"], expected: "bluechip set your gas settings to usdc" },
      { key: "rate.class", value: "high", expected: "bluechip set your request rate to high" },
      { key: "channels.telegram", value: false, expected: "bluechip turned Telegram off for you" },
      { key: "channels.telegram", value: true, expected: "bluechip turned Telegram on for you" },
      { key: "nope", value: 1, expected: "bluechip changed your plan's limits" }
    ]
  )("an override of $key to $value", ({ expected, key, value }) => {
    assert.strictEqual(
      describeAudit(auditEntry({ action: "override.set", actor: "admin", summary: "", changes: { key, value } })),
      expected
    )
  })

  it.each(
    [
      { key: "exports.perMonth", expected: "Your exports went back to your plan's" },
      { key: "nope", expected: "A limit went back to your plan's" }
    ]
  )("an override of $key removed", ({ expected, key }) => {
    assert.strictEqual(
      describeAudit(
        auditEntry({ action: "override.removed", summary: "", target: { type: "entitlement", id: key } })
      ),
      expected
    )
  })
})

describe("actorLabel", () => {
  it.each(
    [
      { actor: "user", actorId: null, action: "agent.lock", summary: "", expected: "You" },
      { actor: "user", actorId: null, action: "recovery.request", summary: "", expected: "Your recovery key" },
      { actor: "user", actorId: null, action: "recovery.complete", summary: "", expected: "Your recovery key" },
      {
        actor: "user",
        actorId: null,
        action: "auth.signIn",
        summary: "Signed in with a recovery key on Chrome",
        expected: "Your recovery key"
      },
      { actor: "agent", actorId: AGENT_ID, action: "intent.sending", summary: "", expected: "Momentum" },
      { actor: "agent", actorId: "agent_gone", action: "intent.sending", summary: "", expected: "An agent" },
      { actor: "automation", actorId: null, action: "intent.proposed", summary: "", expected: "An automation" },
      { actor: "assistant", actorId: null, action: "intent.proposed", summary: "", expected: "The assistant" },
      { actor: "system", actorId: null, action: "agent.expire", summary: "", expected: "bluechip" },
      { actor: "admin", actorId: "admin_1", action: "override.set", summary: "", expected: "bluechip's team" },
      { actor: "support", actorId: "admin_1", action: "support.view", summary: "", expected: "bluechip support" }
    ] as const
  )("$actor doing $action: $expected", ({ action, actor, actorId, expected, summary }) => {
    assert.strictEqual(actorLabel(auditEntry({ actor, actorId, action, summary }), agentNames), expected)
  })
})

describe("matchesAuditSearch", () => {
  it.each(
    [
      { search: "", expected: true },
      { search: "nvidia", expected: true },
      { search: "MOMENTUM filled", expected: true },
      { search: "  nvidia   momentum ", expected: true },
      { search: "nvidia tesla", expected: false }
    ]
  )("“$search”", ({ expected, search }) => {
    assert.strictEqual(matchesAuditSearch(["A buy of Nvidia filled", "Momentum"], search), expected)
  })
})
