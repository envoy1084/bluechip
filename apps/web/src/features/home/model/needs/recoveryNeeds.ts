// Your account's safety: a recovery under way (act now), and, once you're settled in, no recovery key yet.
import { isOpen } from "@bluechip/domain/recovery/Recovery"
import * as DateTime from "effect/DateTime"
import { whenText } from "../time.ts"
import type { Need, NeedsFacts } from "./need.ts"

/** A recovery under way: what it's doing, and to cancel it if it isn't you. */
export const recoveryNeed = (recovery: NeedsFacts["recovery"], now: Date, zone: string): ReadonlyArray<Need> => {
  const request = recovery?.request
  if (request == null || !isOpen(request)) return []

  const detail = request.status === "executing" ?
    "A new passkey is taking over your account. If it isn't you, check your security now." :
    request.status === "requesting" || request.executableAt === null ?
    "Its request is on its way to Base. If it isn't you, cancel it." :
    `If it isn't you, cancel it. It can take over ${whenText(DateTime.toDateUtc(request.executableAt), now, zone)}.`
  return [{
    key: "recovery",
    tone: "urgent",
    title: "Your account is being recovered",
    detail,
    action: { _tag: "security" },
    actionLabel: "Review"
  }]
}

/** No recovery key, once you're settled in. */
export const recoveryKeyNeed = (facts: NeedsFacts): ReadonlyArray<Need> =>
  !facts.settled || facts.recovery === null || facts.recovery.key !== null ? [] : [{
    key: "recoveryKey",
    tone: "info",
    title: "Add a recovery key",
    detail: "If you lose this device, a second passkey gets you back in.",
    action: { _tag: "security" },
    actionLabel: "Add key"
  }]
