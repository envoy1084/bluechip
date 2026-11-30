// An agent's sessions as its history says them: when each was locked (in the viewer's time) and by whom, and what it
// changed from the one locked before it.
import type { AgentSession, SessionAuthor } from "@bluechip/domain/agents/Agent"
import { policyOf, type SpecChanges } from "@bluechip/domain/policies/Catalog"
import { formatDate } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { localTimeZone } from "../../../lib/localTime.ts"
import { dayLabel } from "./fieldText.ts"

const AUTHOR: Readonly<Record<SessionAuthor, string>> = {
  owner: "by you",
  assistant: "asked by the assistant, signed by you",
  automation: "asked by an automation, signed by you"
}

/** "Locked Mon 24 Aug, 14:30 by you, until 22 Nov", from what the session records. */
export const sessionWhen = (
  session: Pick<AgentSession, "status" | "createdBy" | "validUntil" | "createdAt" | "installedAt" | "endedAt">,
  timeZone = localTimeZone()
): string => {
  const start = session.installedAt === null ?
    `Asked ${dayLabel(session.createdAt)}` :
    `Locked ${formatDate(DateTime.toDateUtc(session.installedAt), { timeZone })}`
  const end = session.endedAt !== null ?
    `, ended ${dayLabel(session.endedAt)}` :
    session.validUntil !== null && session.status === "active" ?
    `, until ${dayLabel(session.validUntil)}` :
    ""
  return `${start} ${AUTHOR[session.createdBy]}${end}`
}

/** What a session changed, in a line: its first rules, a renewal, or each rule that moved. */
export const sessionChangeLine = (changes: SpecChanges | null): string => {
  if (changes === null) return "Its first rules."
  const moved = changes.policies.filter((change) => !policyOf(change.policy).hidden)
  if (moved.length === 0) return "The same rules, renewed."
  return `${
    moved.map(({ policy, change }) => {
      const verb = change === "added" ? "added" : change === "removed" ? "removed" : change
      return `${policyOf(policy).title} ${verb}`
    }).join(", ")
  }.`
}
