import type { RequestId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import {
  agentsReactivityKey,
  BluechipApiClient,
  liveReactivityKey,
  planReactivityKey
} from "../../../lib/api/client.ts"
import { signWithPasskey } from "../../../lib/passkey.ts"

export const signOutAtom = BluechipApiClient.mutation("auth", "logout")

export const setDisplayNameAtom = BluechipApiClient.mutation("account", "setDisplayName")

/** Removes every agent with one Face ID: one owner operation revokes all their sessions onchain. */
export const removeAllAgentsAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(requestId: RequestId) {
    const client = yield* BluechipApiClient
    const removal = yield* client.agents.removeAll({ payload: { requestId } })
    return yield* client.agents.confirmRemoveAll({
      params: { id: removal.id },
      payload: { credential: yield* signWithPasskey(removal.options) }
    })
  }),
  { reactivityKeys: [agentsReactivityKey] }
)

/** Your exports refetch when this key is invalidated (one asked for, or one being built looked at again). */
export const exportsReactivityKey = "exports"

/** Your gas setting and this month's sponsored budget; refetched when the plan's area changes. */
export const gasSettingAtom = BluechipApiClient.query("gas", "setting", {
  reactivityKeys: [planReactivityKey, liveReactivityKey]
})

export const changeGasModeAtom = BluechipApiClient.mutation("gas", "change")

/** Your plan, what it includes as resolved for you, and every meter used and left. */
export const planAtom = BluechipApiClient.query("plans", "mine", {
  reactivityKeys: [planReactivityKey, liveReactivityKey]
})

/** Your exports, newest first. */
export const exportsAtom = BluechipApiClient.query("exports", "list", {
  reactivityKeys: [exportsReactivityKey, liveReactivityKey]
})

export const createExportAtom = BluechipApiClient.mutation("exports", "create")
