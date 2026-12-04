// The panel's admin console actions: what the console's pages read beyond its session, which the Admin tab sets in the
// store's settings.
import { type ActionDef, defineAction } from "../../store.ts"
import { clearFeedback } from "../../world/feedback.ts"

/** Everyone's feedback gone: the console's Feedback page shows its empty inbox. */
export const emptyFeedback = defineAction("admin.emptyFeedback", () => {
  clearFeedback()
})

export const ADMIN_ACTIONS: ReadonlyArray<ActionDef> = [emptyFeedback].map((action) => action.def)
