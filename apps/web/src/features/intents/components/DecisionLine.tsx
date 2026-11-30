import type { Decision } from "@bluechip/domain/intents/Intent"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useNow } from "../../../hooks/useNow.ts"
import { decisionText } from "../model/decisionText.ts"

const LOOK: Readonly<Record<Decision["_tag"], { readonly icon: IconName; readonly tone: string }>> = {
  Passes: { icon: "check-circle", tone: "text-gain" },
  OverLargestTrade: { icon: "face-id", tone: "text-blue" },
  Ask: { icon: "face-id", tone: "text-blue" },
  Refused: { icon: "stop-sign", tone: "text-loss" },
  Wait: { icon: "clock", tone: "text-warn" },
  Limited: { icon: "hourglass", tone: "text-blue" },
  Switched: { icon: "pause", tone: "text-warn" }
}

/**
 * What the pipeline decided, in a sentence with its icon; a wait says when it tries again, a limit when it resets.
 * `besideStatus`: shown next to a status that already says "Blocked", so a refusal names only the rule and why.
 */
export function DecisionLine(
  { decision, besideStatus = false, className }: Readonly<{
    decision: Decision
    besideStatus?: boolean
    className?: string
  }>
) {
  const now = useNow(60_000)
  const { icon, tone } = LOOK[decision._tag]

  return (
    <span className={cn("flex items-start gap-1.5 text-label-sm font-[550]", tone, className)}>
      <Icon name={icon} size={14} className="mt-px shrink-0" />
      <span>{decisionText(decision, { besideStatus, now })}</span>
    </span>
  )
}
