// An audit entry's time, record and subject as its row shows them: when, at a glance and exactly; every field it holds
// in words; and where in the app the thing it was about lives.
import type { AuditEntry, Via } from "@bluechip/domain/audit/Audit"
import { formatRelative, formatTime } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import type { AgentNames } from "../../../lib/auditText.ts"

/** The row's time under its day: "Just now", "12 min ago", "3 h ago" within a day, then the time, "22:03". */
export const auditWhen = (at: DateTime.Utc, now: Date, timeZone: string): string => {
  const date = DateTime.toDateUtc(at)
  return now.getTime() - date.getTime() < 86_400_000 ?
    formatRelative(date, now, { timeZone }) :
    formatTime(date, { timeZone })
}

/** The exact moment, to the second, in the viewer's zone: "Thu 26 Nov 2026, 22:03:15". */
export const auditExactTime = (at: DateTime.Utc, timeZone: string): string => {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  })
  const p = Object.fromEntries(format.formatToParts(DateTime.toDateUtc(at)).map((part) => [part.type, part.value]))
  return `${p["weekday"]} ${p["day"]} ${p["month"]} ${p["year"]}, ${p["hour"]}:${p["minute"]}:${p["second"]}`
}

const VIA: Readonly<Record<Via, string>> = {
  web: "The app",
  telegram: "Telegram",
  assistant: "The assistant",
  api: "The API",
  schedule: "bluechip, on its own",
  admin: "bluechip's admin console"
}

const OUTCOMES: Readonly<Record<"refused" | "failed", string>> = {
  refused: "Refused",
  failed: "Failed"
}

/** The entry's record in words: when exactly, through what, how it ended if it didn't go through, why, where. */
export const auditRecord = (
  entry: AuditEntry,
  timeZone: string
): ReadonlyArray<{ readonly label: string; readonly value: string }> => [
  { label: "When", value: auditExactTime(entry.at, timeZone) },
  { label: "Through", value: VIA[entry.via] },
  ...(entry.outcome === "allowed" ? [] : [{ label: "Outcome", value: OUTCOMES[entry.outcome] }]),
  ...(entry.reason === null ? [] : [{ label: "Reason", value: entry.reason }]),
  ...(entry.client === null ? [] : [{ label: "Browser", value: entry.client.userAgent }])
]

const TARGETS: Readonly<Record<string, string>> = {
  intent: "Trade",
  agent: "Agent",
  automation: "Automation",
  passkey: "Passkey",
  recoveryKey: "Recovery key",
  recovery: "Recovery",
  session: "Device",
  channelLink: "Chat",
  transfer: "Withdrawal",
  account: "Account",
  entitlement: "Limit",
  plan: "Plan",
  user: "User"
}

/**
 * The ids an entry carries, each named, for copying rather than reading: the entry's own, what it was about, and the
 * agent that acted when that's another.
 */
export const auditIds = (entry: AuditEntry): ReadonlyArray<{ readonly label: string; readonly id: string }> => [
  { label: "Entry", id: entry.id },
  ...(entry.target === null ? [] : [{ label: TARGETS[entry.target.type] ?? "Subject", id: entry.target.id }]),
  ...(entry.actor !== "agent" || entry.actorId === null || entry.actorId === entry.target?.id ?
    [] :
    [{ label: "Agent", id: entry.actorId }])
]

/** What changed, as indented JSON, or `null` when the entry carries nothing. */
export const auditChanges = (entry: AuditEntry): string | null => {
  const changes = entry.changes
  if (changes === null) return null
  if (typeof changes === "object" && Object.keys(changes).length === 0) return null
  return JSON.stringify(changes, null, 2)
}

/** Where an entry's subject lives in the app, and its name there. */
export type AuditSubject =
  | { readonly _tag: "Agent"; readonly agentId: string; readonly label: string }
  | { readonly _tag: "Trade"; readonly agentId: string | null; readonly label: string }
  | { readonly _tag: "Automation"; readonly automationId: string; readonly label: string }
  | { readonly _tag: "Security"; readonly label: string }
  | { readonly _tag: "Chats"; readonly label: string }
  | { readonly _tag: "Portfolio"; readonly label: string }
  | { readonly _tag: "Settings"; readonly label: string }

/** The thing an entry is about, to link to: its agent, trade, automation, security setting, chat, money or plan. */
export const auditSubject = (entry: AuditEntry, agentName: AgentNames = () => undefined): AuditSubject | undefined => {
  const target = entry.target
  if (target === null) return undefined

  switch (target.type) {
    case "intent": {
      const agentId = entry.actor === "agent" ? entry.actorId : null
      const label = agentId === null ? "Trade" : `${agentName(agentId) ?? "An agent"}'s trade`
      return { _tag: "Trade", agentId, label }
    }
    case "agent":
      return {
        _tag: "Agent",
        agentId: target.id,
        label: agentName(target.id) ?? /^(.+): [a-z]+$/.exec(entry.summary)?.[1] ?? "Agent"
      }
    case "automation":
      return {
        _tag: "Automation",
        automationId: target.id,
        label: /^(.+): [a-z]+$/.exec(entry.summary)?.[1] ?? "Automation"
      }
    case "passkey":
      return { _tag: "Security", label: "Passkeys" }
    case "recoveryKey":
    case "recovery":
      return { _tag: "Security", label: "Recovery" }
    case "session":
      return { _tag: "Security", label: "Devices" }
    case "channelLink":
      return { _tag: "Chats", label: "Telegram" }
    case "transfer":
      return { _tag: "Portfolio", label: "Portfolio" }
    case "entitlement":
    case "plan":
      return { _tag: "Settings", label: "Your plan" }
    default:
      return undefined
  }
}
