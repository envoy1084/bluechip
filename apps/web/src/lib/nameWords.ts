// How a name under bchip.eth reads: each status a handle can have and each reason a claim is refused, in one map, the
// lines around claiming, changing and releasing one, and showing it on Base.
import { HANDLE_MAX, HANDLE_MIN } from "@bluechip/domain/names/Handle"
import { NAME_PARENT, type NameRefused } from "@bluechip/domain/names/Name"
import type { NameOnBaseStatus } from "@bluechip/ui/bluechip/name-on-base"
import { formatDate } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import type { NameFieldState } from "./nameField.ts"

/** The suffix shown after the field: `.bchip.eth`. */
export const NAME_SUFFIX = `.${NAME_PARENT}`

/** Why a handle can't be had, as the field and a refused claim say it. */
const REASONS: Readonly<Record<NameRefused["reason"], string>> = {
  taken: "Someone has this name. Try another.",
  tooSoon: "You changed your name in the last 30 days.",
  invalid: "That has characters names can't use. Try letters, numbers, hyphens or emoji.",
  tooShort: `Use at least ${HANDLE_MIN} characters.`,
  tooLong: `Use ${HANDLE_MAX} characters or fewer.`,
  dots: `Leave out the dots: your name is one word before ${NAME_SUFFIX}.`,
  reserved: "This one is kept for a stock, a company, a well-known person or bluechip, so no one can pass as them."
}

/** The one privacy line every place a name is picked shows. */
export const NAME_PRIVACY = "Anyone can see what this name holds on Base. Pick something that isn't your real name."

/** When names can't be reached (Namespace is down). */
export const NAMES_UNAVAILABLE = "Names can't be claimed right now. Try again later."

/** `alice` as the whole name: `alice.bchip.eth`. */
export const fullName = (handle: string): string => `${handle}${NAME_SUFFIX}`

/** When a name can change again, in the viewer's zone: "You can change it again on Sun 3 Jan." */
export const changeAgainText = (at: DateTime.Utc, timeZone: string): string =>
  `You can change it again on ${formatDate(DateTime.toDateUtc(at), { timeZone, time: false })}.`

/** What the field says under it in each state; `undefined` when there's nothing to say. */
export const nameFieldText = (state: NameFieldState): string | undefined => {
  switch (state._tag) {
    case "idle":
      return undefined
    case "checking":
      return `Checking ${fullName(state.handle)}…`
    case "available":
      return `${fullName(state.handle)} is free.`
    case "taken":
      return REASONS.taken
    case "refused":
      return REASONS[state.reason]
    case "yours":
      return "This is your name now."
    case "unavailable":
      return NAMES_UNAVAILABLE
  }
}

/** Why a claim was refused: `tooSoon` with the day it can change again. */
export const refusalText = (refusal: Pick<NameRefused, "reason" | "nextChangeAt">, timeZone: string): string =>
  refusal.reason === "tooSoon" && refusal.nextChangeAt !== null ?
    changeAgainText(refusal.nextChangeAt, timeZone) :
    REASONS[refusal.reason]

/** The question before releasing a name. */
export const releaseTitle = (name: string): string => `Release ${name}?`

/** What releasing a name means. */
export const RELEASE_CONSEQUENCE = "It stops pointing to your account, and anyone can claim it after you."

/** The sign-up switch that shows the name on Base once it's claimed. */
export const SHOW_ON_BASE_LABEL = "Show this name on Base"

/** Sign-up's line before the Face ID that shows the name on Base. */
export const SHOW_ON_BASE_ASK = "One more Face ID to show your name on Base"

/** What "Shown on Base" means in each state, under its title in Settings; `undefined` while it's read. */
export const nameOnBaseText = (status: NameOnBaseStatus, name: string): string | undefined => {
  switch (status) {
    case "shown":
      return `Wallets and Basescan show your account as ${name}.`
    case "notShown":
    case "unknown":
      return `Wallets and Basescan can show your account as ${name}. It takes one Face ID.`
    case "showing":
      return "It shows as soon as Base has it, in a few seconds."
    case "checking":
      return undefined
  }
}
