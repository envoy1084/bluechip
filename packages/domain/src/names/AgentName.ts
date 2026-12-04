/**
 * An agent's name under its account's: `momentum.alice.bchip.eth`. Its label, the public records that tie it to what
 * Base enforces for it (the configuration and terms its session runs on), and the check anyone can repeat.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Erc8004Listing, Reputation } from "./Erc8004.ts"
import { HANDLE_MAX } from "./Handle.ts"
import { NAME_PARENT } from "./Name.ts"
import { ROLE_WORDS } from "./reserved/RoleWords.ts"

/**
 * The records on an agent's name, every one public (ENS text records).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AgentRecords = {
  kind: "bluechip.kind",
  account: "bluechip.account",
  accountAddress: "bluechip.accountAddress",
  sessionKey: "bluechip.sessionKey",
  chain: "bluechip.chain",
  permission: "bluechip.permission",
  config: "bluechip.config",
  terms: "bluechip.terms",
  guard: "bluechip.guard",
  rules: "bluechip.rules",
  status: "bluechip.status",
  lockedUntil: "bluechip.lockedUntil",
  public: "bluechip.public",
  summary: "bluechip.summary",
  spec: "bluechip.spec",
  template: "bluechip.template",
  erc8004: "bluechip.erc8004",
  url: "url",
  avatar: "avatar",
  header: "header",
  description: "description"
} as const

/**
 * The private record (Namespace's metadata, never in ENS) that finds an agent's name from the agent.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AGENT_ID_METADATA = "bluechip.agentId"

/**
 * What an agent's name says about it: active, paused, or past its lock.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const AgentNameStatus = Schema.Literals(["active", "paused", "expired"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type AgentNameStatus = typeof AgentNameStatus.Type

/**
 * The label an agent's name takes under its account's handle: its name in small letters and hyphens, cut to a label's
 * length, `agent` when nothing is left or it reads as staff, and numbered past the account's other agents' labels
 * (`momentum-2`).
 *
 * **Example** (Labels)
 *
 * ```ts import.meta.vitest
 * import { agentLabel } from "@bluechip/domain/names/AgentName"
 *
 * assert.strictEqual(agentLabel("Momentum", "alice", new Set()), "momentum.alice")
 * assert.strictEqual(agentLabel("Momentum", "alice", new Set(["momentum.alice"])), "momentum-2.alice")
 * ```
 *
 * @stability unstable
 * @category names
 * @since 0.0.0
 */
export const agentLabel = (agentName: string, handle: string, taken: ReadonlySet<string>): string => {
  const words = agentName.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  const plain = words.replace(/-/g, "")
  const base = words === "" || ROLE_WORDS.some((word) => plain.includes(word)) ? "agent" : words

  for (let n = 1;; n++) {
    const suffix = n === 1 ? "" : `-${n}`
    const label = `${base.slice(0, HANDLE_MAX - suffix.length).replace(/-+$/, "")}${suffix}.${handle}`
    if (!taken.has(label)) return label
  }
}

/**
 * The full name of an agent's label: `momentum.alice` is `momentum.alice.bchip.eth`.
 *
 * @stability unstable
 * @category names
 * @since 0.0.0
 */
export const agentNameOf = (label: string): string => `${label}.${NAME_PARENT}`

/**
 * What an agent's records are written from: its account's name, the chain and its session, and the configuration and
 * terms read from Base for that session.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface AgentNameFacts {
  readonly label: string
  readonly accountName: string
  /** The account the agent trades from, where its money is (the name's address too). */
  readonly accountAddress: string
  /** The agent's own key: the address that signs its operations, holding nothing. */
  readonly sessionKey: string
  readonly chainId: number
  readonly permissionId: string
  readonly config: string
  readonly terms: string
  readonly guard: string
  readonly rules: string
  readonly status: AgentNameStatus
  readonly lockedUntil: string
  readonly siteUrl: string
  readonly artUrl: string
  /** The agent's art seed (`agentArtSeed`): its account's address and lane. */
  readonly artSeed: string
  /**
   * When the agent is public: its rules in words (`describeSpec`'s sentences) and the template it started from
   * (`custom` without one); `null` while it isn't.
   */
  readonly published: { readonly sentences: ReadonlyArray<string>; readonly template: string } | null
}

/**
 * The most characters an ENS text record holds (Namespace's limit).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_RECORD_LENGTH = 2000

const GENERIC_DESCRIPTION = "An agent on bluechip, trading within rules Base enforces."

/**
 * An agent's rules as one paragraph: each of `describeSpec`'s sentences ("Buy and sell NVIDIA") ended with a full stop
 * where it has none, for the places that show them as text rather than a list (its name's records, its ERC-8004
 * registration file, a link preview).
 *
 * **Example** (Two rules)
 *
 * ```ts import.meta.vitest
 * import { rulesProse } from "@bluechip/domain/names/AgentName"
 *
 * rulesProse(["Buy and sell NVIDIA", "Spend up to $500 a day"]) // => "Buy and sell NVIDIA. Spend up to $500 a day."
 * ```
 *
 * @stability unstable
 * @category records
 * @since 0.0.0
 */
export const rulesProse = (sentences: ReadonlyArray<string>): string =>
  sentences.map((sentence) => sentence.trim()).filter((sentence) => sentence !== "")
    .map((sentence) => /[.!?]$/.test(sentence) ? sentence : `${sentence}.`).join(" ")

/**
 * The text records an agent's name carries, from its facts.
 *
 * @stability unstable
 * @category records
 * @since 0.0.0
 */
export const agentRecords = (facts: AgentNameFacts): Record<string, string> => {
  return {
    [AgentRecords.kind]: "agent",
    [AgentRecords.account]: facts.accountName,
    [AgentRecords.accountAddress]: facts.accountAddress,
    [AgentRecords.sessionKey]: facts.sessionKey,
    [AgentRecords.chain]: String(facts.chainId),
    [AgentRecords.permission]: facts.permissionId,
    [AgentRecords.config]: facts.config,
    [AgentRecords.terms]: facts.terms,
    [AgentRecords.guard]: facts.guard,
    [AgentRecords.rules]: facts.rules,
    [AgentRecords.status]: facts.status,
    [AgentRecords.lockedUntil]: facts.lockedUntil,
    [AgentRecords.url]: `${facts.siteUrl}/agent/${facts.label}`,
    [AgentRecords.avatar]: `${facts.artUrl}/art/butterfly/${facts.artSeed}.png`,
    [AgentRecords.header]: `${facts.artUrl}/art/header/${facts.artSeed}.png`,
    [AgentRecords.description]: facts.published === null ?
      GENERIC_DESCRIPTION :
      (facts.published.sentences[0] === undefined
        ? GENERIC_DESCRIPTION
        : rulesProse(facts.published.sentences.slice(0, 1)))
        .slice(0, MAX_RECORD_LENGTH),
    ...(facts.published === null ? {} : {
      [AgentRecords.public]: "1",
      [AgentRecords.summary]: rulesProse(facts.published.sentences).slice(0, MAX_RECORD_LENGTH),
      [AgentRecords.spec]: `${facts.artUrl}/api/public/agents/${facts.label}/spec`,
      [AgentRecords.template]: facts.published.template
    })
  }
}

/**
 * How an agent's name stands against Base: its records match what the chain holds for its session (`verified`), one
 * doesn't (`mismatch`, naming it), or they couldn't all be read (`unreadable`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const AgentCheckStatus = Schema.Literals(["verified", "mismatch", "unreadable"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type AgentCheckStatus = typeof AgentCheckStatus.Type

/**
 * The record that disagreed with the chain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const AgentCheckMismatch = Schema.Literals(["config", "terms"])

/**
 * The check's verdict: compares the configuration and terms an agent's name claims with what Base answers for its
 * session (`TradeGuard.configOf`, then `AgentConfigs.termsOf`), `null` where the chain or a record couldn't be read.
 *
 * **Example** (A name that matches)
 *
 * ```ts import.meta.vitest
 * import { checkAgent } from "@bluechip/domain/names/AgentName"
 *
 * checkAgent({ config: "0xa", terms: "0xb" }, { config: "0xA", terms: "0xB" }) // => { status: "verified", mismatch: null }
 * ```
 *
 * @stability unstable
 * @category checks
 * @since 0.0.0
 */
export const checkAgent = (
  claimed: { readonly config: string | null; readonly terms: string | null },
  onchain: { readonly config: string | null; readonly terms: string | null }
): { readonly status: AgentCheckStatus; readonly mismatch: typeof AgentCheckMismatch.Type | null } => {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  if (claimed.config === null || claimed.terms === null || onchain.config === null || onchain.terms === null) {
    return { status: "unreadable", mismatch: null }
  }
  if (!same(claimed.config, onchain.config)) return { status: "mismatch", mismatch: "config" }
  if (!same(claimed.terms, onchain.terms)) return { status: "mismatch", mismatch: "terms" }
  return { status: "verified", mismatch: null }
}

/**
 * An agent's name as its owner sees it in the app: the name, and whether it's on.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AgentNameInfo extends Schema.Class<AgentNameInfo>("@bluechip/domain/names/AgentName/AgentNameInfo")({
  agentId: Schema.String,
  name: Schema.NullOr(Schema.String)
}) {}

/**
 * An agent's public profile: who it is, whose it is, where it stands and the check against Base, with the values the
 * check compared (each readable on Basescan). No money, no trades and no rules text.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AgentProfile extends Schema.Class<AgentProfile>("@bluechip/domain/names/AgentName/AgentProfile")({
  name: Schema.String,
  label: Schema.String,
  accountName: Schema.String,
  /** The account's address: where the agent's money is, and the name's address. */
  account: Schema.String,
  /** The agent's own key, which signs its operations and holds nothing. */
  sessionKey: Schema.String,
  chainId: Schema.Int,
  status: AgentNameStatus,
  lockedUntil: Schema.NullOr(Schema.String),
  rules: Schema.String,
  guard: Schema.String,
  config: Schema.String,
  terms: Schema.String,
  permission: Schema.String,
  avatar: Schema.String,
  header: Schema.String,
  check: Schema.Struct({ status: AgentCheckStatus, mismatch: Schema.NullOr(AgentCheckMismatch) }),
  /** Whether its account has a public profile (`/u/<handle>`) to link to. */
  accountProfile: Schema.Boolean,
  /** Whether its owner made it public: its rules are then shown and it can be copied. */
  public: Schema.Boolean,
  /** Its rules in words, while public: what it can do and what it never does. */
  can: Schema.Array(Schema.String),
  never: Schema.Array(Schema.String),
  /** While public: whether its published rules hash to the terms Base holds, so copying gives the same limits. */
  specVerified: Schema.Boolean,
  /** Its ERC-8004 listing, when listed. */
  erc8004: Schema.NullOr(Erc8004Listing),
  /** Its feedback in ERC-8004's Reputation Registry, when listed and readable. */
  reputation: Schema.NullOr(Reputation)
}) {}
