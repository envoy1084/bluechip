// The account's audit log as the server writes it: each entry's action, actor, channel and summary in the words of the
// server's own `AuditLog` callers (`Signed in on Safari on Mac`, `Tech picker: lock`, `Weekly Apple: created`), so
// the web's `auditText` reads them as it reads the server's. Trades' entries are told from the intents themselves
// (`audit.ts` beside the world).
import { AuditEntry, type Outcome, type Via } from "@bluechip/domain/audit/Audit"
import type { AuditEventId } from "@bluechip/domain/Ids"
import { formatDollars } from "@bluechip/domain/policies/Format"
import type { Transfer } from "@bluechip/domain/portfolio/Transfer"
import * as DateTime from "effect/DateTime"
import { ACCOUNT_ADDRESS, type Cast, USER_ID } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { PlanSlice } from "../plan.ts"
import { accountAgeDays, minutesAgo, type Security } from "./security.ts"

const DAY = 24 * 60

/** An audit entry before its place in the chain. */
export interface AuditDraft {
  readonly at: DateTime.Utc
  readonly actor: AuditEntry["actor"]
  readonly actorId?: string | null
  readonly via: Via
  readonly action: string
  readonly target: AuditEntry["target"]
  readonly outcome?: Outcome
  readonly reason?: string | null
  readonly summary: string
  readonly changes?: AuditEntry["changes"]
  /** The browser it came from, as the server keeps a user agent's family. */
  readonly browser?: string | null
}

// A made-up chain: each entry's hash is its place in hex, and the next one's `prevHash`.
const hashOf = (n: number) => n.toString(16).padStart(64, "0")

/** The entry of `draft` with id number `id`, `place`th in the account's chain. */
export const auditOf = (draft: AuditDraft, id: number, place: number): AuditEntry =>
  new AuditEntry({
    id: previewId("audit", id) as AuditEventId,
    at: draft.at,
    userId: USER_ID,
    actor: draft.actor,
    actorId: draft.actorId ?? null,
    via: draft.via,
    action: draft.action,
    target: draft.target,
    outcome: draft.outcome ?? "allowed",
    reason: draft.reason ?? null,
    requestId: null,
    traceId: null,
    client: draft.browser == null ? null : { ipHash: "0".repeat(64), userAgent: draft.browser },
    summary: draft.summary,
    changes: draft.changes ?? null,
    prevHash: hashOf(place - 1),
    hash: hashOf(place)
  })

/** The user's own action on the web, from `browser`. */
const yours = (
  at: DateTime.Utc,
  action: string,
  target: AuditEntry["target"],
  summary: string,
  browser: string | null = "Chrome"
): AuditDraft => ({ at, actor: "user", via: "web", action, target, summary, browser })

/** The audit log a scenario starts with, oldest first. */
export const startingAudit = (
  cast: Cast,
  now: Date,
  security: Security,
  plan: PlanSlice,
  transfers: ReadonlyArray<Transfer>
): Array<AuditDraft> => {
  const drafts: Array<AuditDraft> = []
  const age = accountAgeDays(cast)
  const opened = minutesAgo(now, Math.max(age * DAY, 15))

  drafts.push(yours(opened, "account.create", { type: "account", id: ACCOUNT_ADDRESS }, "Account created", "Safari"))

  // Each device signed in when it did, and again every few days back to the account's start: a busy account's log is
  // long enough to page through.
  const every = cast.scenario === "heavy" ? 2 : 9
  for (const device of security.devices) {
    const signIn = (at: DateTime.Utc) =>
      yours(
        at,
        "auth.signIn",
        { type: "session", id: device.id },
        `Signed in on ${device.device}`,
        device.device.split(" ")[0] ?? null
      )
    drafts.push(signIn(device.signedInAt))
    const since = Math.floor((now.getTime() - DateTime.toEpochMillis(device.signedInAt)) / 60_000)
    for (let minutes = since + every * DAY; minutes < age * DAY; minutes += every * DAY) {
      drafts.push(signIn(minutesAgo(now, minutes)))
    }
  }

  for (const passkey of security.passkeys.slice(1)) {
    drafts.push(
      yours(passkey.createdAt, "owner.add", { type: "passkey", id: passkey.id }, `${passkey.label} added as an owner`)
    )
  }
  if (security.recoveryKey !== null) {
    const key = security.recoveryKey
    drafts.push(
      yours(key.createdAt, "recoveryKey.add", { type: "recoveryKey", id: key.id }, `${key.label} set up for recovery`)
    )
  }
  if (security.recovery !== null) {
    const request = security.recovery
    drafts.push(
      yours(
        DateTime.subtract(request.requestedAt, { minutes: 2 }),
        "auth.signIn",
        { type: "session", id: previewId("session", 99) },
        "Signed in with a recovery key on Firefox on Windows",
        "Firefox"
      ),
      yours(
        request.requestedAt,
        "recovery.request",
        { type: "recovery", id: request.id },
        "A recovery key asked to replace your passkeys",
        "Firefox"
      )
    )
  }
  if (cast.scenario === "heavy") {
    drafts.push({
      ...yours(
        minutesAgo(now, 3 * DAY + 95),
        "recovery.request",
        null,
        "A recovery key asked to replace your passkeys"
      ),
      browser: "Firefox",
      outcome: "refused",
      reason: "A recovery was already under way."
    })
  }
  for (const link of security.links) {
    drafts.push({
      at: link.linkedAt,
      actor: "user",
      via: "telegram",
      action: "channel.link",
      target: { type: "channelLink", id: link.id },
      summary: "Telegram linked"
    })
  }

  for (const agent of cast.agents) {
    // A draft or an agent still locking has no lock yet: the server writes it once the session is installed.
    if (agent.state === "draft" || agent.state === "locking") continue
    const target = { type: "agent", id: agent.id }
    const verb = (at: DateTime.Utc, action: string, byBluechip = false): AuditDraft => ({
      at,
      actor: byBluechip ? "system" : "user",
      via: byBluechip ? "schedule" : "web",
      action: `agent.${action}`,
      target,
      summary: `${agent.name}: ${action}`,
      browser: byBluechip ? null : "Chrome"
    })
    drafts.push(verb(minutesAgo(now, agent.ageDays * DAY + 29), "lock"))
    if (agent.state === "paused") drafts.push(verb(minutesAgo(now, 5 * 60), "pause"))
    if (agent.state === "expired") drafts.push(verb(minutesAgo(now, (agent.ageDays - 90) * DAY), "expire", true))
    if (agent.state === "removed") drafts.push(verb(minutesAgo(now, 60 * DAY), "revoke"))
  }

  cast.automations.forEach((automation, index) => {
    const created = minutesAgo(now, (automation.ageDays ?? age - 8 - index) * DAY)
    const target = { type: "automation", id: automation.id }
    drafts.push(yours(created, "automation.created", target, `${automation.name}: created`))
    if (automation.state === "paused") {
      drafts.push(yours(minutesAgo(now, (index + 2) * DAY), "automation.paused", target, `${automation.name}: paused`))
    }
  })

  for (const transfer of transfers) {
    if (transfer.kind !== "withdrawal" || transfer.status === "failed") continue
    drafts.push(
      yours(
        transfer.createdAt,
        "withdrawal.send",
        { type: "transfer", id: transfer.id },
        `Withdrew ${formatDollars(transfer.amount)} of USDC`
      )
    )
  }

  for (const override of plan.overrides) {
    drafts.push({
      at: override.createdAt,
      actor: "admin",
      actorId: override.setBy,
      via: "admin",
      action: "override.set",
      target: { type: "entitlement", id: override.key },
      reason: override.reason,
      summary: `${override.key} set to ${JSON.stringify(override.value)}`,
      changes: { key: override.key, value: override.value }
    })
  }

  return drafts.toSorted((a, b) => DateTime.toEpochMillis(a.at) - DateTime.toEpochMillis(b.at))
}
