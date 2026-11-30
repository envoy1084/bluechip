// The mock API's admin console: signed in as an admin (or as support with `?adminRole=support`, kept for the tab until
// `?adminRole=admin`), finding the cast's user, their free plan with the overrides set here, plan changes, the
// switches, and their audit log with each look written to it. Support's changes are `Forbidden`, as on the server.
import { BluechipApi } from "@bluechip/domain/Api"
import { AdminUser } from "@bluechip/domain/api/AdminApi"
import { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { AuditEntry } from "@bluechip/domain/audit/Audit"
import { Conflict, Forbidden, NotFound, SignatureRejected } from "@bluechip/domain/Errors"
import type { Address, AdminId, AuditEventId, OverrideId, UserId } from "@bluechip/domain/Ids"
import { METERS, MeterUsage } from "@bluechip/domain/plans/Meters"
import { FREE_PLAN, Override, resolve } from "@bluechip/domain/plans/Plan"
import { Switch, SwitchName } from "@bluechip/domain/plans/Switches"
import { PlanUsage } from "@bluechip/domain/plans/Usage"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { ACCOUNT_ADDRESS, USER_ID } from "../../world/cast.ts"
import { previewId } from "../../world/ids.ts"
import { pageOf } from "../account/pages.ts"
import { scenarioPlanUsage } from "../account/plan.ts"
import { Preview } from "../Preview.ts"

const ROLE_KEY = "bluechip.preview.adminRole"
const ADMIN_ID = previewId("admin", 1) as AdminId

// The role from the page's `?adminRole`, kept for the tab; an admin unless asked otherwise.
const currentRole = Effect.sync((): Admin["role"] => {
  try {
    const asked = new URLSearchParams(globalThis.location.search).get("adminRole")
    if (asked === "admin" || asked === "support") sessionStorage.setItem(ROLE_KEY, asked)
    return sessionStorage.getItem(ROLE_KEY) === "support" ? "support" : "admin"
  } catch {
    return "admin"
  }
})

const mayChange = Effect.flatMap(currentRole, (role) => role === "admin" ? Effect.void : Effect.fail(new Forbidden()))

const userExists = (id: UserId) => id === USER_ID ? Effect.void : Effect.fail(new NotFound({ resource: "user", id }))

const AdminHandlers = HttpApiBuilder.group(
  BluechipApi,
  "admin",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    let overrides: Array<Override> = []
    let switches = SwitchName.literals.map((name) =>
      new Switch({ name, on: true, stocks: [], reason: null, changedBy: null, changedAt: null })
    )
    // Support's looks and admins' changes, newest first, on top of the world's own log.
    const written: Array<AuditEntry> = []

    const write = (fields: Pick<AuditEntry, "actor" | "action" | "target" | "reason" | "summary" | "changes">) =>
      Effect.map(DateTime.now, (at) => {
        const n = preview.world.account.audit.length + written.length + 1
        written.unshift(
          new AuditEntry({
            id: previewId("audit", 10_000 + n) as AuditEventId,
            at,
            userId: USER_ID,
            actorId: ADMIN_ID,
            via: "admin",
            outcome: "allowed",
            requestId: null,
            traceId: null,
            client: null,
            prevHash: (n - 1).toString(16).padStart(64, "0"),
            hash: n.toString(16).padStart(64, "0"),
            ...fields
          })
        )
      })

    const user = Effect.map(DateTime.now, (now) =>
      new AdminUser({
        id: USER_ID,
        displayName: preview.world.cast.displayName,
        address: ACCOUNT_ADDRESS as Address,
        createdAt: DateTime.subtract(now, { days: 30 })
      }))

    return handlers.handleAll({
      users: ({ query }) =>
        Effect.map(user, (found) => {
          const q = (query.q ?? "").trim().toLowerCase()
          const matches = q === "" || q === found.id || q === found.address?.toLowerCase() ||
            (found.displayName ?? "").toLowerCase().startsWith(q)
          return pageOf(matches ? [found] : [], { pageSize: query.pageSize ?? 25, pageToken: query.pageToken })
        }),
      usage: ({ params }) =>
        Effect.gen(function*() {
          yield* userExists(params.id)
          const base = yield* scenarioPlanUsage(preview)
          const now = yield* DateTime.now
          const entitlements = resolve(FREE_PLAN, overrides, now)
          return new PlanUsage({
            ...base,
            entitlements,
            overrides,
            meters: base.meters.map((meter) => {
              const key = METERS[meter.meter].limit
              const limit = key === null ? null : entitlements[key]
              return new MeterUsage({ ...meter, limit: typeof limit === "number" ? limit : null })
            })
          })
        }),
      setOverride: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          yield* userExists(params.id)
          const override = new Override({
            id: previewId("override", overrides.length + 1) as OverrideId,
            userId: params.id,
            key: payload.key,
            value: payload.value,
            reason: payload.reason,
            setBy: ADMIN_ID,
            until: payload.until,
            createdAt: yield* DateTime.now
          })
          overrides = [override, ...overrides.filter((each) => each.key !== payload.key)]
          yield* write({
            actor: "admin",
            action: "override.set",
            target: { type: "entitlement", id: payload.key },
            reason: payload.reason,
            summary: `${payload.key} set to ${JSON.stringify(payload.value)}`,
            changes: { key: payload.key, value: payload.value }
          })
          return override
        }),
      removeOverride: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          const override = overrides.find((each) => each.id === params.id)
          if (override === undefined) return yield* new NotFound({ resource: "override", id: params.id })
          overrides = overrides.filter((each) => each.id !== params.id)
          yield* write({
            actor: "admin",
            action: "override.removed",
            target: { type: "entitlement", id: override.key },
            reason: payload.reason,
            summary: `${override.key} back to the plan's`,
            changes: null
          })
          return override
        }),
      assignPlan: ({ params }) =>
        Effect.gen(function*() {
          yield* mayChange
          yield* userExists(params.id)
          return yield* new Conflict({ reason: "samePlan" })
        }),
      switches: () => Effect.sync(() => switches),
      setSwitch: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          const changed = new Switch({
            name: params.name,
            on: payload.on,
            stocks: payload.on ? [] : payload.stocks,
            reason: payload.reason,
            changedBy: ADMIN_ID,
            changedAt: yield* DateTime.now
          })
          switches = switches.map((each) => each.name === params.name ? changed : each)
          return changed
        }),
      audit: ({ params, query }) =>
        Effect.gen(function*() {
          yield* userExists(params.id)
          yield* write({
            actor: (yield* currentRole) === "admin" ? "admin" : "support",
            action: "support.view",
            target: { type: "user", id: params.id },
            reason: query.reason,
            summary: "Support opened this account's history.",
            changes: null
          })
          return pageOf([...written, ...preview.world.account.audit], {
            pageSize: query.pageSize ?? 50,
            pageToken: query.pageToken
          })
        })
    })
  })
)

const AdminAuthHandlers = HttpApiBuilder.group(
  BluechipApi,
  "adminAuth",
  Effect.fn(function*(handlers) {
    const rejected = () => Effect.fail(new SignatureRejected({ reason: "unknownPasskey" }))

    return handlers.handleAll({
      enrollOptions: rejected,
      enroll: rejected,
      signInOptions: () => Effect.die("Preview mode is signed in to the admin console already"),
      signIn: rejected,
      me: () => Effect.map(currentRole, (role) => new Admin({ id: ADMIN_ID, name: "Preview admin", role })),
      signOut: () => Effect.void
    })
  })
)

export const AdminGroupsLive = Layer.mergeAll(AdminHandlers, AdminAuthHandlers)
