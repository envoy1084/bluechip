// Trades waiting for your approval: how many, from which agents, and when the first one expires.
import * as DateTime from "effect/DateTime"
import { untilText } from "../time.ts"
import { names, type Need, type NeedsFacts } from "./need.ts"

/** The trades waiting for you, one line; urgent within the hour before the first expires. */
export const approvalsNeed = (facts: NeedsFacts, now: Date): ReadonlyArray<Need> => {
  if (facts.approvals.length === 0) return []

  const count = facts.approvals.length
  const from = [...new Set(facts.approvals.flatMap((intent) => intent.agentId === null ? [] : [intent.agentId]))]
    .flatMap((id) => facts.agents.find((agent) => agent.id === id)?.name ?? [])
  const ends = facts.approvals
    .flatMap((intent) => intent.expiresAt === null ? [] : [DateTime.toEpochMillis(intent.expiresAt)])
    .toSorted((a, b) => a - b)[0]

  const sentences = [
    ...(from.length === 0 ? [] : [`From ${names(from)}.`]),
    ...(ends === undefined ? [] : [`${count === 1 ? "It" : "The first"} expires ${untilText(new Date(ends), now)}.`])
  ]
  return [{
    key: "approvals",
    tone: ends !== undefined && ends - now.getTime() < 60 * 60_000 ? "urgent" : "warn",
    title: count === 1 ? "1 trade waits for your approval" : `${count} trades wait for your approval`,
    detail: sentences.length === 0 ? "Review it before it expires." : sentences.join(" "),
    action: { _tag: "approvals" },
    actionLabel: "Review"
  }]
}
