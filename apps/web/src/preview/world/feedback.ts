// The feedback the preview's admin console reads: a few reports of each kind (a user's, the assistant's and
// bluechip's own), and whatever is sent from the preview's pages while it runs.
import { Feedback, type FeedbackInput } from "@bluechip/domain/feedback/Feedback"
import type { FeedbackId } from "@bluechip/domain/Ids"
import * as DateTime from "effect/DateTime"
import { USER_ID } from "./cast.ts"
import { previewId } from "./ids.ts"

const hoursAgo = (hours: number) => DateTime.subtract(DateTime.nowUnsafe(), { hours })

const sent: Array<Feedback> = [
  new Feedback({
    id: previewId("feedback", 3) as FeedbackId,
    userId: USER_ID,
    source: "automatic",
    kind: "broken",
    rating: null,
    text: "getAgent failed unexpectedly.",
    expected: null,
    about: { tool: "getAgent", toolCallId: "toolu_preview_3" },
    surface: "web",
    path: null,
    context: { release: "preview", model: "claude-sonnet-5-5", error: "{\"_tag\":\"MalformedOutput\"}" },
    status: "new",
    createdAt: hoursAgo(2)
  }),
  new Feedback({
    id: previewId("feedback", 2) as FeedbackId,
    userId: USER_ID,
    source: "assistant",
    kind: "missing",
    rating: null,
    text: "The user wants to set a price alert without an agent; no tool does that.",
    expected: "A way to be told when Nvidia crosses $200.",
    about: { tool: "createAutomation" },
    surface: "web",
    path: null,
    context: { release: "preview" },
    status: "seen",
    createdAt: hoursAgo(26)
  }),
  new Feedback({
    id: previewId("feedback", 1) as FeedbackId,
    userId: USER_ID,
    source: "user",
    kind: "confusing",
    rating: null,
    text: "I didn't understand why my agent waited on Saturday.",
    expected: null,
    about: {},
    surface: "web",
    path: "/agents",
    context: { release: "preview" },
    status: "resolved",
    createdAt: hoursAgo(50)
  })
]

/** Everyone's feedback, newest first. */
export const allFeedback = (): ReadonlyArray<Feedback> => sent

/** Feedback sent from the preview's pages; the same request id answers the same feedback. */
export const giveFeedback = (input: FeedbackInput, requestIds: Map<string, FeedbackId>): Feedback => {
  const known = requestIds.get(input.requestId)
  const existing = known === undefined ? undefined : sent.find((item) => item.id === known)
  if (existing !== undefined) return existing

  const feedback = new Feedback({
    id: previewId("feedback", 100 + sent.length) as FeedbackId,
    userId: USER_ID,
    source: "user",
    kind: input.kind,
    rating: input.rating,
    text: input.text,
    expected: null,
    about: input.about,
    surface: "web",
    path: input.path,
    context: { release: "preview" },
    status: "new",
    createdAt: DateTime.nowUnsafe()
  })
  sent.unshift(feedback)
  requestIds.set(input.requestId, feedback.id)
  return feedback
}

/** Moves feedback on; `undefined` when there's none with `id`. */
export const setFeedbackStatus = (id: FeedbackId, status: Feedback["status"]): Feedback | undefined => {
  const at = sent.findIndex((item) => item.id === id)
  if (at === -1) return undefined
  const moved = new Feedback({ ...sent[at]!, status })
  sent[at] = moved
  return moved
}

/** Empties everyone's feedback, for the console's empty inbox. */
export const clearFeedback = () => {
  sent.length = 0
}
