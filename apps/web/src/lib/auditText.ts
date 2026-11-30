// An audit entry in words: what happened, and who did it. Names come from the entry's own summary, which the server
// writes with the agent, stock, passkey or device's name at the time; an agent's current name wins when it's known.
import type { AuditEntry } from "@bluechip/domain/audit/Audit"
import { type EntitlementKey, ENTITLEMENTS, type EntitlementValue } from "@bluechip/domain/plans/Entitlements"
import * as Predicate from "effect/Predicate"
import { entitlementValueText } from "./entitlementWords.ts"

/** An agent's current name by its id, when the viewer's agents are loaded. */
export type AgentNames = (id: string) => string | undefined

const noNames: AgentNames = () => undefined

// The first group of `pattern` in the entry's summary, when it matches.
const named = (entry: Pick<AuditEntry, "summary">, pattern: RegExp): string | undefined =>
  pattern.exec(entry.summary)?.[1]

// "Buy of Nvidia: filled", as the server writes it.
const TRADE_SUMMARY = /^(Switch|Buy|Sale) of (.+): [a-zA-Z]+$/

const TRADE_NOUNS: Readonly<Record<string, (stock: string) => string>> = {
  Buy: (stock) => `a buy of ${stock}`,
  Sale: (stock) => `a sale of ${stock}`,
  Switch: (stock) => `a switch out of ${stock}`
}

const tradeOf = (entry: Pick<AuditEntry, "summary">): string => {
  const match = TRADE_SUMMARY.exec(entry.summary)
  return match === null ? "a trade" : TRADE_NOUNS[match[1]!]!(match[2]!)
}

const capitalized = (text: string) => text[0]!.toUpperCase() + text.slice(1)

const INTENT: Readonly<Record<string, (trade: string) => string>> = {
  proposed: (trade) => `${capitalized(trade)} was proposed`,
  deciding: (trade) => `${capitalized(trade)} was checked against its rules`,
  waiting: (trade) => `${capitalized(trade)} is waiting`,
  needsApproval: (trade) => `${capitalized(trade)} needs your approval`,
  awaitingSignature: (trade) => `${capitalized(trade)} is waiting for your Face ID`,
  sending: (trade) => `${capitalized(trade)} was sent`,
  confirming: (trade) => `${capitalized(trade)} is confirming`,
  filled: (trade) => `${capitalized(trade)} filled`,
  failed: (trade) => `${capitalized(trade)} failed`,
  blocked: (trade) => `A rule stopped ${trade}`,
  declined: (trade) => `You declined ${trade}`,
  expired: (trade) => `${capitalized(trade)} expired`,
  cancelled: (trade) => `${capitalized(trade)} was cancelled`
}

const agentNameOf = (entry: AuditEntry, agentName: AgentNames): string => {
  const id = entry.target?.type === "agent" ? entry.target.id : null
  return (id === null ? undefined : agentName(id)) ?? named(entry, /^(.+): [a-z]+$/) ?? "An agent"
}

// What you did to an agent, as done and as tried (a refused or failed attempt).
const AGENT: Readonly<Record<string, (name: string, byBluechip: boolean, tried: boolean) => string>> = {
  lock: (name, _, tried) => tried ? `You tried to lock ${name}'s rules` : `You locked ${name}'s rules with Face ID`,
  change: (name, _, tried) =>
    tried ? `You tried to change ${name}'s rules` : `You changed ${name}'s rules with Face ID`,
  renew: (name, _, tried) => tried ? `You tried to renew ${name}'s key` : `You renewed ${name}'s key with Face ID`,
  revoke: (name, _, tried) => tried ? `You tried to remove ${name}` : `You removed ${name}`,
  pause: (name, byBluechip, tried) =>
    byBluechip ?
      (tried ? `bluechip tried to pause ${name}` : `bluechip paused ${name}`) :
      (tried ? `You tried to pause ${name}` : `You paused ${name}`),
  resume: (name, _, tried) => tried ? `You tried to resume ${name}` : `You resumed ${name}`,
  expire: (name) => `${name}'s key expired`
}

const isEntitlementKey = (key: unknown): key is EntitlementKey => typeof key === "string" && key in ENTITLEMENTS

const overrideSet = (entry: AuditEntry): string => {
  const changes = entry.changes
  const fields: Readonly<Record<string, unknown>> = Predicate.isObject(changes) && !Array.isArray(changes) ?
    changes as Readonly<Record<string, unknown>> :
    {}
  const key = fields["key"]
  if (!isEntitlementKey(key)) return "bluechip changed your plan's limits"
  const value = fields["value"]
  return typeof value === "boolean" ?
    `bluechip turned ${ENTITLEMENTS[key].noun} ${value ? "on" : "off"} for you` :
    `bluechip set your ${ENTITLEMENTS[key].noun} to ${entitlementValueText(key, value as EntitlementValue)}`
}

const overrideRemoved = (entry: AuditEntry): string => {
  const key = entry.target?.id
  return isEntitlementKey(key) ?
    `Your ${ENTITLEMENTS[key].noun} went back to your plan's` :
    "A limit went back to your plan's"
}

const planName = (entry: AuditEntry): string => {
  const name = entry.target?.id.split("@")[0] ?? ""
  return name === "" ? "another plan" : `the ${capitalized(name)} plan`
}

/**
 * One entry in words: what happened, naming the agent, stock, passkey or device it was about. A refused or failed
 * action is told as an attempt ("You tried to lock Nimbus's rules"), never as if it happened.
 */
export const describeAudit = (entry: AuditEntry, agentName: AgentNames = noNames): string => {
  const [subject, verb] = entry.action.split(".") as [string, string]
  const tried = entry.outcome !== "allowed"

  switch (subject) {
    case "intent":
      return INTENT[verb]?.(tradeOf(entry)) ?? `${capitalized(tradeOf(entry))} changed`
    case "agent":
      return AGENT[verb]?.(agentNameOf(entry, agentName), entry.actor === "system", tried) ?? entry.summary
  }

  if (tried) return attemptOf(entry)

  switch (entry.action) {
    case "account.create":
      return "You opened your account"
    case "auth.signIn": {
      const device = named(entry, / on (.+)$/) ?? "a device"
      return entry.summary.includes("recovery key") ?
        `Someone signed in with your recovery key on ${device}` :
        `You signed in on ${device}`
    }
    case "auth.signOut":
      return `${named(entry, /^(.+) signed out$/) ?? "A device"} was signed out`
    case "owner.add":
      return `${named(entry, /^(.+) added as an owner$/) ?? "A passkey"} became one of your passkeys`
    case "owner.remove":
      return `${named(entry, /^(.+) removed as an owner$/) ?? "A passkey"} was removed from your passkeys`
    case "recoveryKey.add":
      return `${named(entry, /^(.+) set up for recovery$/) ?? "A passkey"} became your recovery key`
    case "recoveryKey.remove":
      return `${named(entry, /^(.+) removed$/) ?? "A passkey"} stopped being your recovery key`
    case "recovery.request":
      return "Your recovery key asked to recover your account"
    case "recovery.complete":
      return "Your account was recovered with your recovery key"
    case "recovery.cancel":
      return "A recovery was cancelled"
    case "automation.created":
      return `You made the automation ${named(entry, /^(.+): created$/) ?? ""}`.trimEnd()
    case "automation.deleted":
      return `You deleted the automation ${named(entry, /^(.+): deleted$/) ?? ""}`.trimEnd()
    case "withdrawal.send":
      return `You withdrew ${named(entry, /^Withdrew (.+) of USDC$/) ?? "money"} to another wallet`
    case "channel.link":
      return "You linked Telegram"
    case "channel.unlink":
      return entry.reason === "blocked" ? "Telegram was unlinked when the bot was blocked" : "You unlinked Telegram"
    case "override.set":
      return overrideSet(entry)
    case "override.removed":
      return overrideRemoved(entry)
    case "plan.assigned":
      return `bluechip moved you to ${planName(entry)}`
    case "support.view":
      return "bluechip support looked at your history"
    default:
      return entry.summary
  }
}

// A refused or failed action other than a trade's or an agent's, as what was tried.
const attemptOf = (entry: AuditEntry): string => {
  switch (entry.action) {
    case "auth.signIn":
      return `Someone tried to sign in on ${named(entry, / on (.+)$/) ?? "a device"}`
    case "owner.add":
      return "Someone tried to add a passkey"
    case "owner.remove":
      return `Someone tried to remove ${named(entry, /^(.+) removed as an owner$/) ?? "a passkey"}`
    case "recoveryKey.add":
      return "Someone tried to set up a recovery key"
    case "recoveryKey.remove":
      return "Someone tried to remove your recovery key"
    case "recovery.request":
      return "Someone tried to recover your account with your recovery key"
    case "recovery.cancel":
      return "Someone tried to cancel a recovery"
    case "automation.created":
      return `You tried to make the automation ${named(entry, /^(.+): created$/) ?? ""}`.trimEnd()
    case "withdrawal.send":
      return `You tried to withdraw ${named(entry, /^Withdrew (.+) of USDC$/) ?? "money"} to another wallet`
    case "channel.link":
      return "You tried to link Telegram"
    default:
      return `Tried: ${entry.summary}`
  }
}

// What your recovery key did is told as its own, not yours: someone else may hold it.
const BY_RECOVERY_KEY = new Set(["recovery.request", "recovery.complete"])

const byRecoveryKey = (entry: AuditEntry) =>
  BY_RECOVERY_KEY.has(entry.action) || (entry.action === "auth.signIn" && entry.summary.includes("recovery key"))

/** Who acted, in words: you, an agent by its name, your recovery key for what it did, or bluechip. */
export const actorLabel = (entry: AuditEntry, agentName: AgentNames = noNames): string => {
  switch (entry.actor) {
    case "user":
      return byRecoveryKey(entry) ? "Your recovery key" : "You"
    case "agent":
      return (entry.actorId === null ? undefined : agentName(entry.actorId)) ?? "An agent"
    case "automation":
      return "An automation"
    case "assistant":
      return "The assistant"
    case "system":
      return "bluechip"
    case "admin":
      return "bluechip's team"
    case "support":
      return "bluechip support"
  }
}

/** Whether an entry matches a search: every word of it in what happened, who did it or what it was about. */
export const matchesAuditSearch = (fields: ReadonlyArray<string>, search: string): boolean => {
  const haystack = fields.join(" ").toLowerCase()
  return search.toLowerCase().split(/\s+/).filter((word) => word !== "").every((word) => haystack.includes(word))
}
