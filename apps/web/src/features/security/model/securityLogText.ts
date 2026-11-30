// The security log's entries in words: what happened and who did it (as the audit log says it), through what, from
// which browser, when in the viewer's time, and how it ended.
import type { AuditEntry, Via } from "@bluechip/domain/audit/Audit"
import type { SecurityLogRowReadyProps } from "@bluechip/ui/bluechip/security-log-row"
import type { IconName } from "@bluechip/ui/icons/icon"
import { formatTime } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { actorLabel, type AgentNames, describeAudit } from "../../../lib/auditText.ts"
import { dayHeading } from "../../../lib/localTime.ts"

type SecurityLogWords = Pick<
  SecurityLogRowReadyProps,
  "summary" | "actor" | "via" | "device" | "at" | "outcome" | "reason" | "icon"
>

// After who did it: "You on the web". A schedule is bluechip on its own, which needs no words.
const VIA: Readonly<Record<Via, string | undefined>> = {
  web: "on the web",
  telegram: "in Telegram",
  assistant: "through the assistant",
  api: "through the API",
  schedule: undefined,
  admin: "from the admin console"
}

const ICONS: Readonly<Record<string, IconName>> = {
  auth: "desktop",
  owner: "key",
  recovery: "shield",
  agent: "agent"
}

/** When, in the viewer's zone: "Today at 09:41", "Yesterday at 18:02", "Mon 23 Nov at 09:41". */
const when = (at: DateTime.Utc, now: Date, timeZone: string): string =>
  `${dayHeading(at, now, timeZone)} at ${formatTime(DateTime.toDateUtc(at), { timeZone })}`

/** One entry of the security log as its row says it. */
export const securityLogRow = (
  entry: AuditEntry,
  agentName: AgentNames,
  now: Date,
  timeZone: string
): SecurityLogWords => {
  const via = VIA[entry.via]
  return {
    summary: describeAudit(entry, agentName),
    actor: actorLabel(entry, agentName),
    ...(via === undefined ? {} : { via }),
    ...(entry.client === null ? {} : { device: entry.client.userAgent }),
    at: when(entry.at, now, timeZone),
    outcome: entry.outcome,
    ...(entry.reason === null ? {} : { reason: entry.reason }),
    icon: ICONS[entry.action.split(".")[0]!] ?? "shield"
  }
}
