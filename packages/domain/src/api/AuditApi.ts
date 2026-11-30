/**
 * The audit log's endpoints: your history of actions, filtered, and the account's security log.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Actor, AuditEntry } from "../audit/Audit.ts"
import { Authentication } from "../Auth.ts"
import { Page, PageQuery } from "../Page.ts"

/**
 * What the audit log filters by: who acted, which of them (an agent, an automation), the action's subject (`agent`
 * for `agent.lock`, `agent.pause`…) and the dates (`from` inclusive, `to` exclusive).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const AuditFilter = {
  actor: Schema.optionalKey(Actor),
  actorId: Schema.optionalKey(Schema.String),
  subject: Schema.optionalKey(Schema.String),
  from: Schema.optionalKey(Schema.DateTimeUtcFromString),
  to: Schema.optionalKey(Schema.DateTimeUtcFromString)
}

/**
 * The audit log: a page of it, newest first; all of it matching the filter as JSON (up to 10,000 entries); and the
 * account's security log (sign-ins, owners, recoveries, agents locked and revoked).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class AuditApi extends HttpApiGroup.make("audit").add(
  HttpApiEndpoint.get("list", "/audit", {
    query: { ...PageQuery, ...AuditFilter },
    success: Page(AuditEntry)
  }),
  HttpApiEndpoint.get("export", "/audit/export", {
    query: AuditFilter,
    success: Schema.Array(AuditEntry)
  }),
  HttpApiEndpoint.get("security", "/audit/security", {
    query: PageQuery,
    success: Page(AuditEntry)
  })
).middleware(Authentication) {}
