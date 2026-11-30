// Intents as the server returns them: an agent's $50 buy of Nvidia, asked at 30 Nov 2026, 10:00 UTC, with the fields
// a test names.
import { Intent } from "@bluechip/domain/intents/Intent"
import * as DateTime from "effect/DateTime"
import { AGENT_ID } from "./auditEntries.ts"

export const INTENT_ID = "intent_01kbz7m3qa7x48m2q5r9t1v3wz"

/** An agent's buy of $50 of Nvidia, still being decided: `fields` on top. */
export const intent = (fields: Partial<ConstructorParameters<typeof Intent>[0]> = {}): Intent =>
  new Intent({
    id: INTENT_ID as Intent["id"],
    agentId: AGENT_ID as Intent["agentId"],
    source: "automation",
    executor: "agent",
    lane: 1,
    leg: { symbol: "NVDA", side: "buy", amount: { usdc: 50_000_000n } } as Intent["leg"],
    reason: "Nvidia dipped.",
    status: "deciding",
    decision: null,
    batch: null,
    route: null,
    tradeId: null,
    expiresAt: null,
    createdAt: DateTime.makeUnsafe("2026-11-30T10:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-11-30T10:00:00Z"),
    ...fields
  })
