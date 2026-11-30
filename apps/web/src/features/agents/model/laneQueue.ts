// An agent's trades in line on its lane, as `LaneQueue` shows them: the one going out first, then the rest in the
// order they were asked, each with why it waits.
import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent, IntentStatus } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { LaneTrade, LaneTradeStatus } from "@bluechip/ui/bluechip/lane-queue"
import * as DateTime from "effect/DateTime"
import { limitedText } from "../../../lib/limitWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { retryText, WAIT_WORDS } from "../../../lib/waitWords.ts"

// Where each status stands in the line; ended trades are out of it.
const IN_LINE: Readonly<Record<IntentStatus, LaneTradeStatus | null>> = {
  proposed: "queued",
  deciding: "queued",
  waiting: "waiting",
  needsApproval: "waiting",
  awaitingSignature: "waiting",
  sending: "sending",
  confirming: "confirming",
  filled: null,
  failed: null,
  blocked: null,
  declined: null,
  expired: null,
  cancelled: null
}

const FIRST: ReadonlyArray<LaneTradeStatus> = ["confirming", "sending"]

const detailOf = (intent: Intent, now: Date, timeZone: string): string | undefined => {
  if (intent.status === "needsApproval") return "Waiting for your approval."
  if (intent.status === "awaitingSignature") return "Waiting for your Face ID."
  if (intent.status !== "waiting" || intent.decision === null) return undefined

  switch (intent.decision._tag) {
    case "Wait": {
      const why = WAIT_WORDS[intent.decision.reason].why
      const retryAt = retryText(intent.decision.until, now, timeZone)
      return `${why.charAt(0).toUpperCase()}${why.slice(1)}. Tries again at ${retryAt}.`
    }
    case "Limited":
      return limitedText(intent.decision, timeZone)
    default:
      return undefined
  }
}

/** The agent's trades still in line, in the order they go out. */
export const laneTrades = (
  intents: ReadonlyArray<Intent>,
  nameOf: (symbol: StockSymbol) => string,
  now: Date,
  timeZone = localTimeZone()
): ReadonlyArray<LaneTrade> =>
  intents
    .flatMap((intent) => {
      const status = IN_LINE[intent.status]
      return status === null ? [] : [{ intent, status }]
    })
    .toSorted((a, b) =>
      Number(FIRST.includes(b.status)) - Number(FIRST.includes(a.status)) ||
      DateTime.toEpochMillis(a.intent.createdAt) - DateTime.toEpochMillis(b.intent.createdAt)
    )
    .map(({ intent, status }) => {
      const detail = detailOf(intent, now, timeZone)
      return {
        id: intent.id,
        title: describeLeg(intent.leg, nameOf),
        status,
        ...(detail === undefined ? {} : { detail })
      }
    })
