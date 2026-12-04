import type { Address, AgentId, RequestId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { accountReactivityKey, BluechipApiClient, liveReactivityKey, securityReactivityKey } from "../lib/api/client.ts"
import { signWithPasskey } from "../lib/passkey.ts"

// A claim, change or release is an account event, which the live stream tells as the security key.
const keys = [accountReactivityKey, securityReactivityKey, liveReactivityKey]

/** Your name under bchip.eth, `null` without one; refetched when the account changes (a claim, a change, a release). */
export const myNameAtom = BluechipApiClient.query("names", "mine", { reactivityKeys: keys })

/** Whether Base shows your account as your name: `notOffered` where this network can't. */
export const primaryNameAtom = BluechipApiClient.query("names", "primary", { reactivityKeys: keys })

/**
 * Shows your name on Base: the owner operation that sets it as the account's primary name, signed with one of your
 * passkeys (Face ID). It's sent once this answers, and shows once it lands, a few seconds later.
 */
export const showNameOnBaseAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(requestId: RequestId) {
    const client = yield* BluechipApiClient
    const request = yield* client.names.preparePrimary({ payload: { requestId } })
    return yield* client.names.confirmPrimary({
      params: { id: request.id },
      payload: { credential: yield* signWithPasskey(request.options) }
    })
  }),
  { reactivityKeys: keys }
)

/** Up to three free handles from your display name, best first. */
export const nameSuggestionsAtom = BluechipApiClient.query("names", "suggest", {})

const checks = Atom.family((handle: string) => BluechipApiClient.query("names", "check", { query: { handle } }))

const nothingToCheck = Atom.make(AsyncResult.initial())

/** Whether a handle can be claimed, and its status as ENSIP-15 normalises it; nothing is asked for `""`. */
export const handleCheckAtom = (handle: string) => handle === "" ? nothingToCheck : checks(handle)

/** Claims a handle, or changes your name to it. */
export const claimNameAtom = BluechipApiClient.mutation("names", "claim")

/** Retires your name for good. */
export const releaseNameAtom = BluechipApiClient.mutation("names", "release")

const lookups = Atom.family((key: string) =>
  BluechipApiClient.query("names", "lookup", {
    payload: { addresses: key.split(",") as Array<Address> },
    // Names rarely change: keep what was read while the tab moves between pages.
    timeToLive: "10 minutes"
  })
)

const nothingToLookUp = Atom.make(AsyncResult.initial())

/**
 * The names Base shows for some addresses (their primary names), by lowercased address; `key` is the addresses,
 * lowercased, sorted and joined by commas (`addressesKey`), so one list asks once.
 */
export const addressNamesAtom = (key: string) => key === "" ? nothingToLookUp : lookups(key)

/** Your agents' names (`momentum.alice.bchip.eth`), by agent id; an agent without one is left out. */
export const agentNamesAtom = BluechipApiClient.query("names", "agentNames", { reactivityKeys: keys })

/** Turns an agent's name on or off. */
export const setAgentNameAtom = BluechipApiClient.mutation("names", "setAgentName")

/** An agent's public profile by its label (`momentum.alice`), checked against Base; anyone may read it. */
export const agentProfileAtom = Atom.family((label: string) =>
  BluechipApiClient.query("public", "agentProfile", { params: { label }, timeToLive: "1 minute", reactivityKeys: keys })
)

/** Makes an agent with a name public (its rules on its profile, copyable) or private. */
export const setAgentPublicAtom = BluechipApiClient.mutation("names", "setAgentPublic")

/** A public agent ready to copy by its name, its rules checked on chain and fitted to your account. */
export const copyPreviewAtom = Atom.family((name: string) =>
  BluechipApiClient.query("names", "copyPreview", { payload: { name } })
)

/**
 * Lists a public agent on ERC-8004: the owner operation that registers it from the account (its name's ENSIP-25 record
 * follows), signed with one of your passkeys (Face ID). It's sent once this answers, and shows once it lands.
 */
export const listOnErc8004Atom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(input: { readonly agentId: AgentId; readonly requestId: RequestId }) {
    const client = yield* BluechipApiClient
    const request = yield* client.names.prepareListing({
      params: { id: input.agentId },
      payload: { requestId: input.requestId }
    })
    return yield* client.names.confirmListing({
      params: { id: request.id },
      payload: { credential: yield* signWithPasskey(request.options) }
    })
  }),
  { reactivityKeys: keys }
)

/** Your public profile's settings: off, with no bio, until you make it public. */
export const profileSettingsAtom = BluechipApiClient.query("names", "profile", { reactivityKeys: keys })

/** Saves your public profile's settings. */
export const setProfileAtom = BluechipApiClient.mutation("names", "setProfile")

/** An account's public profile by its handle; anyone may read it. */
export const accountProfileAtom = Atom.family((handle: string) =>
  BluechipApiClient.query("public", "accountProfile", {
    params: { handle },
    timeToLive: "1 minute",
    reactivityKeys: keys
  })
)

/** Moves an agent's name to another label under yours, any time. */
export const renameAgentAtom = BluechipApiClient.mutation("names", "renameAgent")

/** A public agent's rules, served only while they hash to the terms its name holds; anyone may read them. */
export const publicAgentSpecAtom = Atom.family((label: string) =>
  BluechipApiClient.query("public", "agentSpec", { params: { label }, timeToLive: "1 minute", reactivityKeys: keys })
)
