// The account's whole audit log, newest first: what the account slice recorded, and each step of every trade as the
// server's `IntentStore` writes it (`Buy of Nvidia: filled`, who moved it, a decision's changes).
import type { AuditEntry, Via } from "@bluechip/domain/audit/Audit"
import { Decision, type Intent, type IntentSource, type IntentStatus } from "@bluechip/domain/intents/Intent"
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { type AuditDraft, auditOf } from "./account/audit.ts"
import type { IntentStep } from "./market/model.ts"
import { nameOf } from "./market/prices.ts"
import { stepsOf } from "./market/steps.ts"
import type { World } from "./World.ts"

const viaOf = (source: IntentSource): Via =>
  source === "channel" ? "telegram" : source === "assistant" ? "assistant" : source === "mcp" ? "api" : "web"

const encodeDecision = Schema.encodeSync(Schema.toCodecJson(Decision))

// One step's entry: you sign, decline and cancel; the agent's key sends; the rest is bluechip deciding and following.
const stepDraft = (intent: Intent, step: IntentStep, before: IntentStatus | undefined): AuditDraft => {
  const event = step.status === "sending" && before === "awaitingSignature" ?
    "Signed" :
    step.status === "confirming" ?
    "Accepted" :
    step.status === "declined" || step.status === "cancelled" ?
    "Owner" :
    before === "deciding" ?
    "Decided" :
    "Other"
  const byOwner = event === "Signed" || event === "Owner"
  const byAgent = event === "Accepted" && intent.executor === "agent"
  const { leg } = intent
  return {
    at: DateTime.makeUnsafe(step.at),
    actor: byOwner ? "user" : byAgent ? "agent" : "system",
    actorId: byAgent ? intent.agentId : null,
    via: byOwner ? viaOf(intent.source) : "schedule",
    action: `intent.${step.status}`,
    target: { type: "intent", id: intent.id },
    outcome: step.status === "blocked" ? "refused" : step.status === "failed" ? "failed" : "allowed",
    summary: `${leg.side === "switch" ? "Switch" : leg.side === "buy" ? "Buy" : "Sale"} of ${
      nameOf(leg.symbol)
    }: ${step.status}`,
    changes: event === "Decided" && intent.decision !== null ? { decision: encodeDecision(intent.decision) } : null
  }
}

// Ids apart from the recorded entries': each intent's steps by its place in the slice.
const INTENT_IDS = 1_000_000

/** Every entry of the account's audit log, newest first, chained oldest to newest. */
export const auditLog = (world: World): Array<AuditEntry> => {
  const entries: Array<{ readonly draft: AuditDraft; readonly id: number }> = world.account.audit.map((
    draft,
    index
  ) => ({
    draft,
    id: index + 1
  }))
  world.market.intents.forEach((record, index) => {
    const steps = stepsOf(record)
    steps.forEach((step, place) => {
      const before = place === 0 ? record.intent.agentId === null ? "awaitingSignature" : "proposed" : steps[place - 1]!
        .status
      entries.push({ draft: stepDraft(record.intent, step, before), id: INTENT_IDS + index * 16 + place })
    })
  })

  return entries
    .toSorted((a, b) => DateTime.toEpochMillis(a.draft.at) - DateTime.toEpochMillis(b.draft.at) || a.id - b.id)
    .map(({ draft, id }, place) => auditOf(draft, id, place + 1))
    .toReversed()
}
