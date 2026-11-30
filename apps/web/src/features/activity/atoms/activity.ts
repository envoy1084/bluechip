import type { ActivityKind, ActivityPeriod } from "@bluechip/domain/activity/Activity"
import * as Atom from "effect/reactivity/Atom"
import { activityAtom } from "../../../atoms/activity.ts"
import { BluechipApiClient, intentsReactivityKey, liveReactivityKey } from "../../../lib/api/client.ts"

/**
 * The pages of activity loaded so far for a kind and a period, read together so the list and its totals cover the
 * same items: `"<kind> <period> <pageToken> <pageToken>…"`, the first token empty.
 */
export const activityPagesAtom = Atom.family((key: string) => {
  const [kind, period, ...pageTokens] = key.split(" ") as [
    typeof ActivityKind.Type,
    typeof ActivityPeriod.Type,
    ...Array<string>
  ]
  return Atom.make((get) =>
    pageTokens.map((pageToken) =>
      get(activityAtom(pageToken === "" ? `${kind} ${period}` : `${kind} ${period} ${pageToken}`))
    )
  )
})

/**
 * Your trades and agents' that haven't gone out, by status: waiting (for cash, Base, gas, a new day) or blocked (by a
 * rule, a plan's limit or a switch); the newest 50 of each, refetched as intents change.
 */
export const unsentIntentsAtom = Atom.family((status: "waiting" | "blocked") =>
  BluechipApiClient.query("intents", "list", {
    query: { status, pageSize: 50 },
    reactivityKeys: [intentsReactivityKey, liveReactivityKey]
  })
)
