// The admin console's queries and changes, over the admin cookie: who's signed in, finding users, a user's plan and
// usage, overrides, plans, switches, and support's look at a user's audit log.
import type { UserId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient } from "../../../lib/api/client.ts"
import { createPasskey, signWithPasskey } from "../../../lib/passkey.ts"

/** Queries about the admin's session refetch when this key is invalidated (signing in or out). */
const adminSessionKey = "adminSession"

/** A user's plan and usage refetch when this key is invalidated (an override set or removed, a plan assigned). */
const adminUsageKey = "adminUsage"

/** The switches refetch when this key is invalidated (one turned on or off). */
const adminSwitchesKey = "adminSwitches"

/** The signed-in admin: their name and role, or `Unauthenticated` when nobody is. */
export const adminMeAtom = BluechipApiClient.query("adminAuth", "me", { reactivityKeys: [adminSessionKey] })

/** Signs in with the admin's own passkey. */
export const adminSignInAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*() {
    const client = yield* BluechipApiClient
    const ceremony = yield* client.adminAuth.signInOptions()
    const credential = yield* signWithPasskey(ceremony.options)
    return yield* client.adminAuth.signIn({ payload: { challengeId: ceremony.challengeId, credential } })
  }),
  { reactivityKeys: [adminSessionKey] }
)

/** Enrolls a passkey of the admin's own from their invite's code, and signs them in with it. */
export const adminEnrollAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(code: string) {
    const client = yield* BluechipApiClient
    const ceremony = yield* client.adminAuth.enrollOptions({ payload: { code } })
    const credential = yield* createPasskey(ceremony.options)
    return yield* client.adminAuth.enroll({ payload: { code, challengeId: ceremony.challengeId, credential } })
  }),
  { reactivityKeys: [adminSessionKey] }
)

export const adminSignOutAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*() {
    const client = yield* BluechipApiClient
    yield* client.adminAuth.signOut()
  }),
  { reactivityKeys: [adminSessionKey] }
)

/** A page of the users a search finds; the key is the search and the page token, as JSON. */
export const adminUsersAtom = Atom.family((key: string) => {
  const { q, pageToken } = JSON.parse(key) as { q: string; pageToken: string | null }
  return BluechipApiClient.query("admin", "users", {
    query: { pageSize: 25, ...(q === "" ? {} : { q }), ...(pageToken === null ? {} : { pageToken }) }
  })
})

/** The pages of a search loaded so far, read together as one list: the key is the search and the pages' tokens. */
export const adminUserPagesAtom = Atom.family((key: string) => {
  const { q, pageTokens } = JSON.parse(key) as { q: string; pageTokens: ReadonlyArray<string | null> }
  return Atom.make((get) => pageTokens.map((pageToken) => get(adminUsersAtom(JSON.stringify({ q, pageToken })))))
})

/** A user's plan, overrides and usage. */
export const adminUsageAtom = Atom.family((userId: UserId) =>
  BluechipApiClient.query("admin", "usage", { params: { id: userId }, reactivityKeys: [adminUsageKey] })
)

export const setOverrideAtom = BluechipApiClient.mutation("admin", "setOverride")
export const removeOverrideAtom = BluechipApiClient.mutation("admin", "removeOverride")
export const assignPlanAtom = BluechipApiClient.mutation("admin", "assignPlan")

/** Clears a user's public profile's bio, or deletes their name, with why. */
export const moderateNameAtom = BluechipApiClient.mutation("admin", "moderateName")

/** What a change that moves a user's plan or usage refetches. */
export const usageChanged = [adminUsageKey]

export const adminSwitchesAtom = BluechipApiClient.query("admin", "switches", { reactivityKeys: [adminSwitchesKey] })
export const setSwitchAtom = BluechipApiClient.mutation("admin", "setSwitch")

/** What turning a switch refetches. */
export const switchesChanged = [adminSwitchesKey]

/**
 * A page of a user's audit log, opened with a reason: each call is a look the server writes to their log, so it runs
 * only when asked, never as a query that refetches by itself.
 */
export const adminAuditAtom = BluechipApiClient.mutation("admin", "audit")

/** Feedback refetches when this key is invalidated (one moved on). */
const adminFeedbackKey = "admin:feedback"

/** A page of everyone's feedback; the key is the filters and the page token, as JSON. */
export const adminFeedbackAtom = Atom.family((key: string) => {
  const { pageToken, source, status } = JSON.parse(key) as {
    status: "new" | "seen" | "resolved" | null
    source: "user" | "assistant" | "automatic" | null
    pageToken: string | null
  }
  return BluechipApiClient.query("admin", "feedback", {
    query: {
      pageSize: 50,
      ...(status === null ? {} : { status }),
      ...(source === null ? {} : { source }),
      ...(pageToken === null ? {} : { pageToken })
    },
    reactivityKeys: [adminFeedbackKey]
  })
})

export const setFeedbackStatusAtom = BluechipApiClient.mutation("admin", "setFeedbackStatus")

/** What moving feedback on refetches. */
export const feedbackChanged = [adminFeedbackKey]
