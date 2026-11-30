import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { systemStatusAtom } from "../../../atoms/system.ts"
import { landingOnly } from "../../../lib/appUrl.ts"

/**
 * How bluechip is doing right now, as the app's banners read it (`GET /api/system/status`): a live dot while
 * everything runs. The landing alone has no API to ask, so it says nothing rather than guess.
 */
export function SystemPulse() {
  if (landingOnly) return null
  return <Pulse />
}

function Pulse() {
  const status = useAtomValue(systemStatusAtom)

  const [tone, words]: readonly [StatusTone, string] = AsyncResult.isInitial(status) ?
    ["neutral", "Checking status"] :
    !AsyncResult.isSuccess(status) ?
    ["neutral", "Status unavailable"] :
    status.value.off.length > 0 ?
    ["attention", "Some parts are paused"] :
    !status.value.bundlerHealthy ?
    ["attention", "Trades are slow to send"] :
    ["positive", "All systems operational"]

  return (
    <output aria-live="polite">
      <StatusPill tone={tone} dot={tone === "positive" ? "live" : true} morph>{words}</StatusPill>
    </output>
  )
}
