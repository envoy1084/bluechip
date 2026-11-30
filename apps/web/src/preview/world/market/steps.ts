// The statuses an intent moved through after its first, for its audit entries: as the tab saw them, or for one made
// before the tab opened, the way to where it ended.
import type { Intent, IntentStatus } from "@bluechip/domain/intents/Intent"
import type { IntentRecord, IntentStep } from "./model.ts"

// The statuses after the first that an intent ending at `intent.status` went through.
const pathOf = (intent: Intent): ReadonlyArray<IntentStatus> => {
  const own = intent.agentId === null
  const approved = !own && intent.executor === "owner"
  const sent: ReadonlyArray<IntentStatus> = own ?
    ["sending", "confirming"] :
    approved ?
    ["deciding", "needsApproval", "awaitingSignature", "sending", "confirming"] :
    ["deciding", "sending", "confirming"]
  const asked: IntentStatus = intent.decision?._tag === "Wait" ? "waiting" : "needsApproval"
  switch (intent.status) {
    case "proposed":
      return []
    case "filled":
    case "failed":
      return [...sent, intent.status]
    case "sending":
    case "confirming":
      return sent.slice(0, sent.indexOf(intent.status) + 1)
    case "awaitingSignature":
      return own ? [] : ["deciding", "needsApproval", "awaitingSignature"]
    case "deciding":
      return ["deciding"]
    case "waiting":
    case "needsApproval":
    case "blocked":
      return ["deciding", intent.status]
    case "declined":
      return ["deciding", "needsApproval", "declined"]
    case "expired":
    case "cancelled":
      return own ? [intent.status] : ["deciding", asked, intent.status]
  }
}

/** The statuses `record` moved through after its first, each with when: as the tab saw them, or spread over its life. */
export const stepsOf = (record: IntentRecord): ReadonlyArray<IntentStep> => {
  if (record.steps !== undefined) return record.steps
  const { intent } = record
  const path = pathOf(intent)
  const from = intent.createdAt.epochMilliseconds
  const span = intent.updatedAt.epochMilliseconds - from
  return path.map((status, index) => ({ status, at: from + (span * (index + 1)) / path.length }))
}
