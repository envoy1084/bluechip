// Your agents: ones that ran out, ones whose rules end soon, and drafts left unlocked once you're settled in.
import type { Agent } from "@bluechip/domain/agents/Agent"
import { SESSION_DAYS } from "@bluechip/domain/agents/Agent"
import * as DateTime from "effect/DateTime"
import { untilText } from "../time.ts"
import { names, type Need, type NeedsFacts, type Tone } from "./need.ts"

/** An agent's rules end within this many days: time to renew. */
export const ENDING_SOON_DAYS = 3

const DAY = 86_400_000

/** When an agent's rules end, in epoch milliseconds; `null` when they never were locked. */
export const endsAt = (agent: Pick<Agent, "lockedUntil">) =>
  agent.lockedUntil === null ? null : DateTime.toEpochMillis(agent.lockedUntil)

/** The agents that ran out, end soon, or are drafts: one line each kind, by name when it's one. */
export const agentsNeed = (facts: NeedsFacts, now: Date): ReadonlyArray<Need> => {
  const time = now.getTime()
  const ranOut = facts.agents.filter((agent) =>
    agent.status === "expired" || (agent.status === "active" && (endsAt(agent) ?? Infinity) <= time)
  )
  const endingSoon = facts.agents.filter((agent) => {
    const end = endsAt(agent)
    return agent.status === "active" && end !== null && end > time && end - time <= ENDING_SOON_DAYS * DAY
  })
  const drafts = facts.settled ? facts.agents.filter((agent) => agent.status === "draft") : []

  const many = (
    key: string,
    tone: Tone,
    list: typeof facts.agents,
    one: (agent: (typeof list)[number]) => Omit<Need, "key" | "tone" | "action">,
    title: string,
    actionLabel: string
  ): ReadonlyArray<Need> => {
    const [first] = list
    if (first === undefined) return []
    if (list.length === 1) return [{ key, tone, action: { _tag: "agent", agentId: first.id }, ...one(first) }]
    return [{
      key,
      tone,
      title,
      detail: `${names(list.map((agent) => agent.name))}.`,
      action: { _tag: "agents" },
      actionLabel
    }]
  }

  return [
    ...many(
      "ranOut",
      "warn",
      ranOut,
      (agent) => ({
        title: `${agent.name} ran out`,
        detail: "Its rules ended, so it can't trade. Renew them to keep it going.",
        actionLabel: "Renew"
      }),
      `${ranOut.length} agents ran out`,
      "Renew"
    ),
    ...many(
      "endingSoon",
      "info",
      endingSoon,
      (agent) => ({
        title: `${agent.name}'s rules end ${untilText(new Date(endsAt(agent)!), now)}`,
        detail: `Renew them with Face ID for another ${SESSION_DAYS} days of trading.`,
        actionLabel: "Renew"
      }),
      `${endingSoon.length} agents' rules end soon`,
      "Renew"
    ),
    ...many(
      "drafts",
      "info",
      drafts,
      (agent) => ({
        title: `${agent.name} isn't trading yet`,
        detail: "It's a draft. Lock its rules with Face ID to start it.",
        actionLabel: "Finish"
      }),
      `${drafts.length} drafts aren't trading yet`,
      "Finish"
    )
  ]
}
