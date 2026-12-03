// Your plan's limits in people's words: what a refusal stopped (`LimitNotice`'s title), the limit as a sentence, and
// when it frees up in the viewer's time. The sentence is the domain's `limitSentence` for meters and counts.
import type { LimitReached } from "@bluechip/domain/Errors"
import type { Decision } from "@bluechip/domain/intents/Intent"
import { type EntitlementKey, entitlementOf, GUARDS } from "@bluechip/domain/plans/Entitlements"
import { limitSentence } from "@bluechip/domain/plans/Limits"
import * as DateTime from "effect/DateTime"
import { localTimeZone, yourDateTime, yourTime } from "./localTime.ts"
import { offerValueText, planThatLifts, planTitle } from "./planOffers.ts"

/** What a refusal stopped, short, for `LimitNotice`'s title. */
export const LIMIT_TITLES: Readonly<Record<EntitlementKey, string>> = {
  // Never refused: a rate and a model are what the plan sets, not a limit something reaches.
  "trading.feeBps": "Your plan's fee",
  "assistant.model": "Your plan's assistant",
  "agents.max": "No more agents on your plan",
  "automations.maxActive": "No more active automations on your plan",
  "automations.runsPerDay": "No more automation runs today",
  "automations.minInterval": "That's sooner than your plan runs it",
  "intents.agentPerDay": "No more agent trades today",
  "gas.sponsoredUsdPerMonth": "No more sponsored gas this month",
  "gas.modes": "That gas setting isn't on your plan",
  "sessions.installsPerMonth": "No more agent locks this month",
  "assistant.usdPerDay": "The assistant is done for today",
  "assistant.usdPerMonth": "The assistant is done for this month",
  "memory.maxItems": "No room for more memories",
  "channels.telegram": "Telegram isn't on your plan",
  "exports.perMonth": "No more exports this month",
  "history.chatRetentionDays": "Older chats aren't kept",
  "rate.class": "That's a lot of requests at once"
}

/** A limit's figures, as `LimitReached` and a `Limited` decision carry them. */
type Limit = Pick<LimitReached, "key" | "limit" | "used" | "resetsAt">

/** The limit as a sentence, without its reset (a notice says that on its own line). */
export const limitText = (limit: Limit): string => {
  const entitlement = entitlementOf(limit.key)
  switch (entitlement.kind) {
    case "meter":
    case "count":
      return limitSentence(limit, null)
    case "duration":
      return entitlement.unit === "days" ?
        `Your plan keeps ${entitlement.noun} for ${limit.limit} days.` :
        `Your plan runs an automation at most every ${Math.round(limit.limit / 60)} min.`
    case "flag":
    case "set":
      return `Your plan doesn't include ${limit.key === "gas.modes" ? "that gas setting" : entitlement.noun}.`
    case "name":
      return "You're sending more requests than your plan allows at once. Try again in a moment."
    case "rate":
      return `Your plan's fee is ${(limit.limit / 100).toFixed(2)}% of each trade.`
  }
}

/**
 * When it frees up, in the viewer's time: a daily limit by its time ("01:00 your time"), a monthly one with its day
 * ("Tue 1 Dec, 05:30 your time"); `undefined` for a limit that never resets.
 */
export const limitResetText = (limit: Pick<Limit, "key" | "resetsAt">, timeZone = localTimeZone()) => {
  if (limit.resetsAt === null) return undefined
  const at = DateTime.toDateUtc(limit.resetsAt)
  return entitlementOf(limit.key).period === "day" ? yourTime(at, timeZone) : yourDateTime(at, timeZone)
}

/**
 * The smallest plan that allows more than `limit`, in a sentence: "Plus allows 5 agents.", "Pro runs an automation
 * every minute at most."; `undefined` when no plan does, or for a guard, which no plan offers more of.
 */
export const liftText = (limit: Pick<Limit, "key" | "limit">): string | undefined => {
  if (GUARDS.has(limit.key)) return undefined
  const plan = planThatLifts(limit.key, limit.limit)
  if (plan === null) return undefined

  const entitlement = entitlementOf(limit.key)
  const value = entitlement[plan] as number
  const name = planTitle(plan)
  const period = entitlement.period === null ? "" : ` a ${entitlement.period}`
  switch (entitlement.unit) {
    case "seconds":
      return `${name} runs an automation ${offerValueText(limit.key, value).toLowerCase()} at most.`
    case "days":
      return `${name} keeps ${entitlement.noun} for ${offerValueText(limit.key, value).toLowerCase()}.`
    case "usd":
      return `${name} allows ${offerValueText(limit.key, value)} of ${entitlement.noun}${period}.`
    default:
      return `${name} allows ${value.toLocaleString("en-US")} ${entitlement.noun}${period}.`
  }
}

/**
 * `LimitNotice`'s props for a refusal: what it stopped, the limit in a sentence, when it frees up and the plan that
 * allows more.
 */
export const limitNotice = (
  limit: Limit,
  timeZone = localTimeZone()
): { readonly title: string; readonly text: string; readonly resetsAt?: string; readonly lift?: string } => {
  const resetsAt = limitResetText(limit, timeZone)
  const lift = liftText(limit)
  return {
    title: LIMIT_TITLES[limit.key],
    text: limitText(limit),
    ...(resetsAt === undefined ? {} : { resetsAt }),
    ...(lift === undefined ? {} : { lift })
  }
}

/** Why a trade the plan's limit stopped wasn't sent: "Your plan's limit of 100 agent trades a day is reached." */
export const limitedReason = (
  decision: Extract<Decision, { _tag: "Limited" }>,
  timeZone = localTimeZone()
): string => {
  const entitlement = entitlementOf(decision.key)
  const amount = entitlement.unit === "usd" ?
    `$${decision.limit.toFixed(2)} of ${entitlement.noun}` :
    `${decision.limit} ${entitlement.noun}`
  const period = entitlement.period === null ? "" : ` a ${entitlement.period}`
  const resetsAt = limitResetText(decision, timeZone)
  const reset = resetsAt === undefined ? "" : ` It resets at ${resetsAt}.`
  return `Your plan's limit of ${amount}${period} is reached.${reset}`
}

/** A trade the plan's limit stopped, as a decision line says it: "Not sent: your plan's limit … is reached." */
export const limitedText = (decision: Extract<Decision, { _tag: "Limited" }>, timeZone = localTimeZone()): string =>
  `Not sent: y${limitedReason(decision, timeZone).slice(1)}`

/**
 * The refusal a form's notice shows: the latest of the limits it can hit (`limits`), unless it has already reset.
 * `undefined` when there's none.
 */
export const refusalFor = (
  refusals: ReadonlyArray<LimitReached>,
  limits: ReadonlyArray<EntitlementKey>,
  now: Date
): LimitReached | undefined =>
  refusals.findLast((refusal) =>
    limits.includes(refusal.key) &&
    (refusal.resetsAt === null || DateTime.toEpochMillis(refusal.resetsAt) > now.getTime())
  )

/** A refusal as one sentence, where a form has no notice of its own: "You have 3 agents, the most your plan allows." */
export const limitProblem = (limit: Limit, timeZone = localTimeZone()): string => {
  const resetsAt = limitResetText(limit, timeZone)
  return `${limitText(limit)}${resetsAt === undefined ? "" : ` It resets at ${resetsAt}.`}`
}
