import { BluechipApiClient, liveReactivityKey, planReactivityKey } from "../lib/api/client.ts"

/** Your plan, what it includes as resolved for you, and every meter used and left. */
export const planAtom = BluechipApiClient.query("plans", "mine", {
  reactivityKeys: [planReactivityKey, liveReactivityKey]
})
