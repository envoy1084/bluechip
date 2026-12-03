import type { Intent } from "@bluechip/domain/intents/Intent"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Link } from "@tanstack/react-router"
import { track } from "../../../../lib/analytics.ts"
import { CancelIntentButton } from "./CancelIntentButton.tsx"

/**
 * What you can do about a trade that hasn't gone out, under its row: cancel one that waits, or review one that waits
 * for your approval. Nothing for any other.
 */
export function IntentAction({ intent }: Readonly<{ intent: Intent }>) {
  if (intent.status === "waiting" || intent.status === "proposed") return <CancelIntentButton intent={intent} />
  if (intent.status !== "needsApproval" && intent.status !== "awaitingSignature") return null

  return (
    <ButtonLink
      size="sm"
      render={<Link to="/approvals" />}
      onClick={() => track({ _tag: "approval_opened", entry: "agent_page" })}
    >
      <Icon name="face-id" size={14} />Review and approve
    </ButtonLink>
  )
}
