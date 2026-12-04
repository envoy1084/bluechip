/**
 * bluechip's admin console: finding a user, a user's plan and usage, overrides with their reasons, plan changes, the global switches,
 * and support's read-only view of a user's audit log. Every change needs a reason and writes an `actor: admin` audit
 * entry; support never acts as the user.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { AuditEntry } from "../audit/Audit.ts"
import { AdminAuthentication } from "../Auth.ts"
import { Conflict, Forbidden, NotFound, Unavailable } from "../Errors.ts"
import { Feedback, FeedbackSource, FeedbackStatus } from "../feedback/Feedback.ts"
import { Address, FeedbackId, OverrideId, RequestId, UserId } from "../Ids.ts"
import { StockSymbol } from "../market/Market.ts"
import { Page, PageQuery } from "../Page.ts"
import { EntitlementKey, EntitlementValue } from "../plans/Entitlements.ts"
import { Assignment, Override, PlanName } from "../plans/Plan.ts"
import { Switch, SwitchName } from "../plans/Switches.ts"
import { PlanUsage } from "../plans/Usage.ts"

/**
 * Why an admin acts: required on every change, kept in the audit entry. Its checks say what's wrong in the console's
 * words.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const AdminReason = Schema.Trimmed.check(
  Schema.isMinLength(3, { message: "Say a little more: at least 3 characters." }),
  Schema.isMaxLength(500, { message: "Keep it under 500 characters." })
)

/**
 * A user as the console finds them: their id, the name they gave, their account's address (`null` before it's made)
 * and when they joined.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export class AdminUser extends Schema.Class<AdminUser>("@bluechip/domain/api/AdminApi/AdminUser")({
  id: UserId,
  displayName: Schema.NullOr(Schema.String),
  address: Schema.NullOr(Address),
  createdAt: Schema.DateTimeUtc
}) {}

/**
 * What finds a user: their id, their account's address (any case), or the start of their display name (any case).
 * Spaces around it are ignored; empty or left out, everyone. Newest first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const AdminUserQuery = Schema.String.check(Schema.isMaxLength(200))

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class AdminApi extends HttpApiGroup.make("admin").add(
  HttpApiEndpoint.get("users", "/admin/users", {
    /** Admins and support both search; a search reads no one's history, so it isn't in anyone's audit log. */
    query: { ...PageQuery, q: Schema.optionalKey(AdminUserQuery) },
    success: Page(AdminUser)
  }),
  HttpApiEndpoint.get("usage", "/admin/users/:id/usage", {
    params: { id: UserId },
    success: PlanUsage,
    error: NotFound
  }),
  HttpApiEndpoint.post("setOverride", "/admin/users/:id/overrides", {
    params: { id: UserId },
    payload: Schema.Struct({
      requestId: RequestId,
      key: EntitlementKey,
      value: EntitlementValue,
      until: Schema.NullOr(Schema.DateTimeUtc),
      reason: AdminReason
    }),
    success: Override,
    /** `Forbidden`: support may only view. */
    error: [NotFound, Forbidden]
  }),
  HttpApiEndpoint.post("removeOverride", "/admin/overrides/:id/remove", {
    params: { id: OverrideId },
    payload: Schema.Struct({ requestId: RequestId, reason: AdminReason }),
    success: Override,
    error: [NotFound, Forbidden]
  }),
  HttpApiEndpoint.post("assignPlan", "/admin/users/:id/plan", {
    params: { id: UserId },
    /** `until`: when it ends, back on free (`null`: until changed again). */
    payload: Schema.Struct({
      requestId: RequestId,
      plan: PlanName,
      reason: AdminReason,
      until: Schema.NullOr(Schema.DateTimeUtc)
    }),
    success: Assignment,
    error: [NotFound, Forbidden, Conflict]
  }),
  HttpApiEndpoint.post("moderateName", "/admin/users/:id/name", {
    params: { id: UserId },
    /** `bio`: clears its public profile's bio; `name`: deletes the name, which anyone may claim after. */
    payload: Schema.Struct({ requestId: RequestId, remove: Schema.Literals(["bio", "name"]), reason: AdminReason }),
    success: Schema.Void,
    /** `NotFound`: no such user, or no name. `Forbidden`: support may only view. */
    error: [NotFound, Forbidden, Unavailable]
  }),
  HttpApiEndpoint.get("switches", "/admin/switches", {
    success: Schema.Array(Switch)
  }),
  HttpApiEndpoint.post("setSwitch", "/admin/switches/:name", {
    params: { name: SwitchName },
    /** `stocks`: for `trading`, the stocks it stops (empty: every stock). */
    payload: Schema.Struct({
      requestId: RequestId,
      on: Schema.Boolean,
      stocks: Schema.Array(StockSymbol),
      reason: AdminReason
    }),
    success: Switch,
    error: Forbidden
  }),
  HttpApiEndpoint.get("audit", "/admin/users/:id/audit", {
    params: { id: UserId },
    /** Support's reason for looking, written to the user's audit log as `support.view`. */
    query: { ...PageQuery, reason: AdminReason },
    success: Page(AuditEntry),
    error: NotFound
  }),
  HttpApiEndpoint.get("feedback", "/admin/feedback", {
    /** Newest first; `status` and `source` narrow it. */
    query: {
      ...PageQuery,
      status: Schema.optionalKey(FeedbackStatus),
      source: Schema.optionalKey(FeedbackSource)
    },
    success: Page(Feedback)
  }),
  HttpApiEndpoint.post("setFeedbackStatus", "/admin/feedback/:id/status", {
    params: { id: FeedbackId },
    payload: Schema.Struct({ status: FeedbackStatus }),
    success: Feedback,
    error: [NotFound, Forbidden]
  })
).middleware(AdminAuthentication) {}
