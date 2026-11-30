// Audit entries as the server writes them: a plain one (you, in the app, allowed), with the fields a test names.
import { AuditEntry } from "@bluechip/domain/audit/Audit"
import * as DateTime from "effect/DateTime"

export const ENTRY_ID = "audit_01kbz7m3qa7x48m2q5r9t1v3wz"
export const USER_ID = "user_01kbz7m3qa7x48m2q5r9t1v3wz"
export const AGENT_ID = "agent_01kbz7m3qa7x48m2q5r9t1v3wz"

/** An entry at 26 Nov 2026, 22:03:15 UTC: `fields` on top of you acting in the app. */
export const auditEntry = (
  fields: Partial<ConstructorParameters<typeof AuditEntry>[0]> & Pick<AuditEntry, "action" | "summary">
): AuditEntry =>
  new AuditEntry({
    id: ENTRY_ID as AuditEntry["id"],
    at: DateTime.makeUnsafe("2026-11-26T22:03:15Z"),
    userId: USER_ID as AuditEntry["userId"],
    actor: "user",
    actorId: null,
    via: "web",
    target: null,
    outcome: "allowed",
    reason: null,
    requestId: null,
    traceId: null,
    client: null,
    changes: null,
    prevHash: "0".repeat(64),
    hash: "1".repeat(64),
    ...fields
  })
