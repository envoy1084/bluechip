import type { RequestId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import { agentsReactivityKey, BluechipApiClient, liveReactivityKey } from "../../../lib/api/client.ts"
import { signWithPasskey } from "../../../lib/passkey.ts"

export const signOutAtom = BluechipApiClient.mutation("auth", "logout")

export const setDisplayNameAtom = BluechipApiClient.mutation("account", "setDisplayName")

/**
 * Removes every agent with one Face ID, and every session on the account bluechip didn't make: one owner operation
 * revokes them all onchain. Answers the agents and the sessions it sent away.
 */
export const removeAllAgentsAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(requestId: RequestId) {
    const client = yield* BluechipApiClient
    const removal = yield* client.agents.removeAll({ payload: { requestId } })
    const agents = yield* client.agents.confirmRemoveAll({
      params: { id: removal.id },
      payload: { credential: yield* signWithPasskey(removal.options) }
    })
    return { agents, foreign: removal.foreign }
  }),
  { reactivityKeys: [agentsReactivityKey] }
)

/** Sessions on your account that bluechip didn't make, as the daily check last found them. */
export const foreignSessionsAtom = BluechipApiClient.query("agents", "foreignSessions", {
  reactivityKeys: [agentsReactivityKey, liveReactivityKey]
})

/** Your exports refetch when this key is invalidated (one asked for, or one being built looked at again). */
export const exportsReactivityKey = "exports"

export const changeGasModeAtom = BluechipApiClient.mutation("gas", "change")

/** Your exports, newest first. */
export const exportsAtom = BluechipApiClient.query("exports", "list", {
  reactivityKeys: [exportsReactivityKey, liveReactivityKey]
})

export const createExportAtom = BluechipApiClient.mutation("exports", "create")
