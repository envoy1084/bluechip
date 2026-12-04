import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { accountReactivityKey, BluechipApiClient, liveReactivityKey } from "../lib/api/client.ts"

/** Your name under bchip.eth, `null` without one; refetched when the account changes (a claim, a change, a release). */
export const myNameAtom = BluechipApiClient.query("names", "mine", {
  reactivityKeys: [accountReactivityKey, liveReactivityKey]
})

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
