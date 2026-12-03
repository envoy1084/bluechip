import type { FeedbackAbout, FeedbackKind } from "@bluechip/domain/feedback/Feedback"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient } from "../lib/api/client.ts"

/** What the feedback dialog opens on: the kind to start from, what it is about, and a thumb down it follows. */
export interface FeedbackAsked {
  readonly kind: FeedbackKind | null
  readonly about: FeedbackAbout
  readonly rating: "down" | null
}

/** The feedback dialog, open on what it was asked about, or closed. Any page can open it. */
export const feedbackDialogAtom = Atom.make<FeedbackAsked | null>(null)

/** Sends feedback to bluechip's team. */
export const giveFeedbackAtom = BluechipApiClient.mutation("feedback", "give")
