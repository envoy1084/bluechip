// What the pipeline decided about an intent, as its decision line says it: a wait with when it tries again, a limit
// with when it resets and a switch with bluechip's reason, all in the viewer's time.
import { describeDecision } from "@bluechip/domain/intents/Describe"
import type { Decision } from "@bluechip/domain/intents/Intent"
import { policyOf } from "@bluechip/domain/policies/Catalog"
import { limitedText } from "../../../lib/limitWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { switchedText } from "../../../lib/switchWords.ts"
import { waitSentence } from "../../../lib/waitWords.ts"

/**
 * `decision` in a sentence. `besideStatus`: shown next to a status that already says "Blocked", so a refusal names
 * only the rule and why.
 */
export const decisionText = (
  decision: Decision,
  options: { readonly besideStatus: boolean; readonly now: Date; readonly timeZone?: string }
): string => {
  const timeZone = options.timeZone ?? localTimeZone()
  switch (decision._tag) {
    case "Passes":
      return "Within its rules, so it sends it itself."
    case "Refused":
      return options.besideStatus ?
        `${policyOf(decision.policy).title}: ${decision.message}` :
        `Blocked by ${policyOf(decision.policy).title}: ${decision.message}`
    case "Wait":
      return waitSentence(decision.reason, decision.until, options.now, timeZone)
    case "Limited":
      return limitedText(decision, timeZone)
    case "Switched":
      return switchedText(decision)
    case "OverLargestTrade":
    case "Ask":
      return describeDecision(decision)
  }
}
