// Feedback in words: what each kind is called where you pick one, and what its box asks.
import type { FeedbackKind } from "@bluechip/domain/feedback/Feedback"

/** The kinds you can pick when you write to bluechip, in the order they're offered. */
export const KINDS: ReadonlyArray<{ readonly kind: FeedbackKind; readonly label: string; readonly asks: string }> = [
  { kind: "broken", label: "Something broke", asks: "What were you doing, and what happened?" },
  { kind: "wrong", label: "Looks wrong", asks: "What looks wrong, and what did you expect?" },
  { kind: "confusing", label: "Confusing", asks: "What was hard to follow?" },
  { kind: "missing", label: "Missing", asks: "What would you like bluechip to do?" },
  { kind: "idea", label: "An idea", asks: "What's your idea?" },
  { kind: "other", label: "Something else", asks: "What would you like to tell us?" }
]

/** What the box asks for `kind`; a thumb down asks what was wrong with the answer. */
export const askFor = (kind: FeedbackKind, rating: "down" | null): string =>
  rating === "down" ? "What was wrong with this answer?" : KINDS.find((each) => each.kind === kind)?.asks ??
    "What would you like to tell us?"
