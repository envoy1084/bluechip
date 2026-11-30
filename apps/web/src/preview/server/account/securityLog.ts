// The mock API's security log: the account's sign-ins (each signed-in device every few days since the account
// opened), the passkeys added, a recovery asked for (and on a busy account, one refused), and
// the agents locked and removed, worded as the server writes them, newest first.
import { AuditEntry, type Outcome, type Via } from "@bluechip/domain/audit/Audit"
import type { AuditEventId } from "@bluechip/domain/Ids"
import * as DateTime from "effect/DateTime"
import { accountAgeDays, minutesAgo } from "../../world/account/security.ts"
import { USER_ID } from "../../world/cast.ts"
import { previewId } from "../../world/ids.ts"
import type { World } from "../../world/World.ts"

const DAY = 24 * 60

interface Draft {
  readonly at: DateTime.Utc
  readonly actor: AuditEntry["actor"]
  readonly via: Via
  readonly action: string
  readonly target: AuditEntry["target"]
  readonly summary: string
  readonly browser: string | null
  readonly outcome?: Outcome
  readonly reason?: string
}

/** The security log of `world` at `now`, newest first. */
export const securityLog = (world: World, now: Date): Array<AuditEntry> => {
  const { account, cast } = world
  const age = accountAgeDays(cast)
  const drafts: Array<Draft> = []

  // Each device signed in when it did, and again every few days back to the account's start: a busy account's log is
  // long enough to page through.
  const every = cast.scenario === "heavy" ? 2 : 9
  for (const device of account.devices) {
    const browser = device.device.split(" ")[0] ?? null
    const signIn = (at: DateTime.Utc): Draft => ({
      at,
      actor: "user",
      via: "web",
      action: "auth.signIn",
      target: { type: "session", id: device.id },
      summary: `Signed in on ${device.device}`,
      browser
    })
    drafts.push(signIn(device.signedInAt))
    const since = Math.floor((now.getTime() - DateTime.toEpochMillis(device.signedInAt)) / 60_000)
    for (let minutes = since + every * DAY; minutes < age * DAY; minutes += every * DAY) {
      drafts.push(signIn(minutesAgo(now, minutes)))
    }
  }

  for (const passkey of account.passkeys.filter((passkey) => !passkey.current)) {
    drafts.push({
      at: passkey.createdAt,
      actor: "user",
      via: "web",
      action: "owner.add",
      target: { type: "passkey", id: passkey.id },
      summary: `${passkey.label} added as an owner`,
      browser: "Chrome"
    })
  }

  if (account.recovery !== null) {
    drafts.push({
      at: account.recovery.requestedAt,
      actor: "user",
      via: "web",
      action: "recovery.request",
      target: { type: "recovery", id: account.recovery.id },
      summary: "Recovery requested",
      browser: "Safari"
    })
  }

  for (const agent of cast.agents) {
    if (agent.state === "draft") continue
    const target = { type: "agent", id: agent.id }
    drafts.push({
      at: minutesAgo(now, agent.ageDays * DAY + 30),
      actor: "user",
      via: "web",
      action: "agent.lock",
      target,
      summary: `${agent.name}: locked`,
      browser: "Chrome"
    })
    if (agent.state === "removed") {
      drafts.push({
        at: minutesAgo(now, 3 * DAY),
        actor: "user",
        via: "telegram",
        action: "agent.revoke",
        target,
        summary: `${agent.name}: revoked`,
        browser: null
      })
    }
  }

  if (cast.scenario === "heavy") {
    drafts.push({
      at: minutesAgo(now, 3 * DAY + 95),
      actor: "user",
      via: "web",
      action: "recovery.request",
      target: null,
      summary: "Recovery requested",
      browser: "Firefox",
      outcome: "refused",
      reason: "A recovery was already under way."
    })
  }

  const sorted = drafts.sort((a, b) => DateTime.toEpochMillis(b.at) - DateTime.toEpochMillis(a.at))
  return sorted.map((draft, index) => {
    const n = sorted.length - index
    return new AuditEntry({
      id: previewId("audit", 9000 + n) as AuditEventId,
      at: draft.at,
      userId: USER_ID,
      actor: draft.actor,
      actorId: null,
      via: draft.via,
      action: draft.action,
      target: draft.target,
      outcome: draft.outcome ?? "allowed",
      reason: draft.reason ?? null,
      requestId: null,
      traceId: null,
      client: draft.browser === null ? null : { ipHash: "0".repeat(64), userAgent: draft.browser },
      summary: draft.summary,
      changes: null,
      prevHash: (n - 1).toString(16).padStart(64, "0"),
      hash: n.toString(16).padStart(64, "0")
    })
  })
}
