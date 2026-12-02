// Why a trade waits instead of going ahead, in people's words: which `WaitingNote` tells it (with a line of its own
// where the note's is too general), the sentence a decision line says, and when it tries again in the viewer's time.
import type { WaitReason } from "@bluechip/domain/intents/Intent"
import type { WaitingReason } from "@bluechip/ui/bluechip/waiting-note"
import { formatDate, formatTime } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { localTimeZone } from "./localTime.ts"

interface WaitWords {
  /** The note that tells it. */
  readonly note: WaitingReason
  /** Why, as the end of "Waiting: …", and the note's own line when it says more than the note's. */
  readonly why: string
  /** Whether `why` replaces the note's line: the note's is general ("Markets are closed, or prices are out of date."). */
  readonly ownLine: boolean
}

export const WAIT_WORDS: Readonly<Record<WaitReason, WaitWords>> = {
  pricesPaused: { note: "prices", why: "markets are closed, and it waits for them to open", ownLine: true },
  pricesStale: { note: "prices", why: "Chainlink's price is too old to trade on", ownLine: true },
  noGas: { note: "gas", why: "your account needs a little ETH for gas", ownLine: true },
  gasPrice: { note: "gas", why: "gas costs more right now than this agent's gas budget allows", ownLine: false },
  gasSpent: { note: "limit", why: "this agent has used today's gas budget", ownLine: true },
  dayEnding: { note: "dayEnding", why: "trades don't go out in the last minute of the UTC day", ownLine: false },
  unavailable: { note: "chain", why: "Base isn't answering right now", ownLine: false },
  cash: { note: "cash", why: "the cash it needs is reserved for another trade that's on its way", ownLine: false },
  shares: {
    note: "shares",
    why: "the shares it sells are reserved for another trade that's on its way",
    ownLine: false
  },
  sponsoredGas: {
    note: "sponsoredGas",
    why: "this month's sponsored gas is spent, and your gas setting doesn't pay from your cash",
    ownLine: false
  }
}

const dayOf = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)

/** When it tries again, in the viewer's time: "14:30" today, else with its day, "Tue 1 Dec, 00:01". */
export const retryText = (until: DateTime.Utc, now: Date, timeZone = localTimeZone()): string => {
  const at = DateTime.toDateUtc(until)
  return dayOf(at, timeZone) === dayOf(now, timeZone) ? formatTime(at, { timeZone }) : formatDate(at, { timeZone })
}

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** `WaitingNote`'s props for a wait: its reason, its own line where it has one, and when it tries again. */
export const waitNote = (
  reason: WaitReason,
  until: DateTime.Utc,
  now: Date,
  timeZone = localTimeZone()
): { readonly reason: WaitingReason; readonly detail?: string; readonly retryAt: string } => {
  const words = WAIT_WORDS[reason]
  const retryAt = retryText(until, now, timeZone)
  return words.ownLine ?
    { reason: words.note, detail: `${capitalize(words.why)}.`, retryAt } :
    { reason: words.note, retryAt }
}

/** A wait as one sentence: "Waiting: Base isn't answering right now. It tries again at 14:30." */
export const waitSentence = (reason: WaitReason, until: DateTime.Utc, now: Date, timeZone = localTimeZone()): string =>
  `Waiting: ${WAIT_WORDS[reason].why}. It tries again at ${retryText(until, now, timeZone)}.`
