// The mock API's admin console: signed in as the panel's Admin tab says (an admin, support, or nobody; `?adminRole=`
// `admin` or `support` sets it too), its passkey sign-in and invites accepted or refused as the panel says, finding the cast's user, their free plan with the world's overrides (the user's plan page reads
// the same), plan changes, the world's switches (the app's banners follow them), and the user's audit log with each
// look and change written to it, and everyone's feedback. Support's changes are `Forbidden`, as on the server.
import { BluechipApi } from "@bluechip/domain/Api"
import { AdminUser } from "@bluechip/domain/api/AdminApi"
import { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { Conflict, Forbidden, NotFound, SignatureRejected } from "@bluechip/domain/Errors"
import type { Address, OverrideId, UserId } from "@bluechip/domain/Ids"
import { Override } from "@bluechip/domain/plans/Plan"
import { Switch } from "@bluechip/domain/plans/Switches"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import type { PreviewStore } from "../../store.ts"
import type { AuditDraft } from "../../world/account/audit.ts"
import { accountAgeDays } from "../../world/account/security.ts"
import { auditLog } from "../../world/audit.ts"
import { ACCOUNT_ADDRESS, USER_ID } from "../../world/cast.ts"
import { allFeedback, setFeedbackStatus } from "../../world/feedback.ts"
import { previewId } from "../../world/ids.ts"
import { ADMIN_ID } from "../../world/plan.ts"
import { planUsageOf } from "../../world/usage.ts"
import { authenticationCeremony, registrationCeremony } from "../account/ceremonies.ts"
import { pageOf } from "../account/pages.ts"
import { Preview } from "../Preview.ts"

const userExists = (id: UserId) => id === USER_ID ? Effect.void : Effect.fail(new NotFound({ resource: "user", id }))

// The role signed in; the page's `?adminRole` sets it first, as a link to the console as support would.
const roleOf = (preview: PreviewStore) =>
  Effect.sync((): Admin["role"] => {
    const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("adminRole")
    if ((asked === "admin" || asked === "support") && preview.settings.admin !== asked) preview.setAdmin(asked)
    return preview.settings.admin === "support" ? "support" : "admin"
  })

const AdminHandlers = HttpApiBuilder.group(
  BluechipApi,
  "admin",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const role = roleOf(preview)
    const mayChange = Effect.flatMap(role, (each) => each === "admin" ? Effect.void : Effect.fail(new Forbidden()))

    // An admin's change or support's look, in the user's audit log as the server writes it.
    const write = (fields: Pick<AuditDraft, "actor" | "action" | "target" | "reason" | "summary" | "changes">) =>
      Effect.sync(() =>
        preview.update((world) => {
          world.account.audit.push({ ...fields, actorId: ADMIN_ID, via: "admin", at: DateTime.nowUnsafe() })
        })
      )

    const user = Effect.map(DateTime.now, (now) =>
      new AdminUser({
        id: USER_ID,
        displayName: preview.world.cast.displayName,
        address: ACCOUNT_ADDRESS as Address,
        createdAt: DateTime.subtract(now, { days: accountAgeDays(preview.world.cast) })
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
          return planUsageOf(preview.world, Date.now())
        }),
      setOverride: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          yield* userExists(params.id)
          const plan = preview.world.plan
          const override = new Override({
            id: previewId("override", plan.overrides.length + 100) as OverrideId,
            userId: params.id,
            key: payload.key,
            value: payload.value,
            reason: payload.reason,
            setBy: ADMIN_ID,
            until: payload.until,
            createdAt: yield* DateTime.now
          })
          plan.overrides = [override, ...plan.overrides.filter((each) => each.key !== payload.key)]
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
          const plan = preview.world.plan
          const override = plan.overrides.find((each) => each.id === params.id)
          if (override === undefined) return yield* new NotFound({ resource: "override", id: params.id })
          plan.overrides = plan.overrides.filter((each) => each.id !== params.id)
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
      switches: () => Effect.sync(() => preview.world.plan.switches),
      moderateName: ({ payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          const mine = preview.world.names.mine
          if (mine === null) return yield* new NotFound({ resource: "name", id: USER_ID })
          preview.update((world) => {
            if (payload.remove === "bio") world.names.profile.bio = null
            else {
              world.names.taken.delete(mine.handle)
              world.names.mine = null
              world.names.agentLabels.clear()
              world.names.profile = { public: false, bio: null, allocation: false }
            }
          })
          yield* write({
            actor: "admin",
            action: payload.remove === "bio" ? "name.bioRemoved" : "name.release",
            target: { type: "name", id: mine.name },
            reason: payload.reason,
            summary: payload.remove === "bio" ? "Removed the public profile's bio" : `Removed ${mine.name}`,
            changes: null
          })
        }),
      setSwitch: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          const changed = new Switch({
            name: params.name,
            on: payload.on,
            stocks: payload.on ? [] : payload.stocks,
            reason: payload.on ? null : payload.reason,
            changedBy: ADMIN_ID,
            changedAt: yield* DateTime.now
          })
          preview.update((world) => {
            world.plan.switches = world.plan.switches.map((each) => each.name === params.name ? changed : each)
          })
          return changed
        }),
      audit: ({ params, query }) =>
        Effect.gen(function*() {
          yield* userExists(params.id)
          const actor = yield* role
          yield* write({
            actor,
            action: "support.view",
            target: { type: "user", id: params.id },
            reason: query.reason,
            summary: actor === "support" ?
              "Support opened this account's history." :
              "An admin opened this account's history.",
            changes: null
          })
          return pageOf(auditLog(preview.world), { pageSize: query.pageSize ?? 50, pageToken: query.pageToken })
        }),
      feedback: ({ query }) =>
        Effect.sync(() =>
          pageOf(
            allFeedback().filter((item) =>
              (query.status === undefined || item.status === query.status) &&
              (query.source === undefined || item.source === query.source)
            ),
            { pageSize: query.pageSize ?? 25, pageToken: query.pageToken }
          )
        ),
      setFeedbackStatus: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* mayChange
          const moved = setFeedbackStatus(params.id, payload.status)
          if (moved === undefined) return yield* new NotFound({ resource: "feedback", id: params.id })
          return moved
        })
    })
  })
)

const AdminAuthHandlers = HttpApiBuilder.group(
  BluechipApi,
  "adminAuth",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const role = roleOf(preview)

    // An admin's passkey accepted, signing them in as an admin, or refused as the panel says.
    const accepted = <A>(answer: () => A) =>
      Effect.suspend(() =>
        preview.settings.adminPasskey === "refused" ?
          Effect.fail(new SignatureRejected({ reason: "unknownPasskey" })) :
          Effect.succeed(answer())
      )
    const signIn = () =>
      accepted(() => {
        preview.setAdmin("admin")
        return new Admin({ id: ADMIN_ID, name: "Preview admin", role: "admin" })
      })

    return handlers.handleAll({
      enrollOptions: () => accepted(() => registrationCeremony(preview.world)),
      enroll: signIn,
      signInOptions: () => Effect.sync(() => authenticationCeremony(preview.world)),
      signIn,
      me: () => Effect.map(role, (each) => new Admin({ id: ADMIN_ID, name: "Preview admin", role: each })),
      signOut: () => Effect.sync(() => preview.setAdmin("signedOut"))
    })
  })
)

export const AdminGroupsLive = Layer.mergeAll(AdminHandlers, AdminAuthHandlers)
