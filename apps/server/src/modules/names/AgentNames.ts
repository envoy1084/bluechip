// Agents' names: `momentum.alice.bchip.eth`, a label with a dot under bchip.eth, in Namespace like every name (nothing
// is stored here). Its records tie it to what Base enforces: the configuration and terms are read from the chain for
// the agent's session, never taken from what bluechip meant to install. Its private metadata (`bluechip.agentId`)
// finds it from the agent. A lock or the account claiming a name creates agents' names; every later event only updates
// a name that exists, so one its owner turned off stays off. The account's name changing moves them; releasing it, or
// removing the agent, deletes them.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { agentTermsReads } from "@bluechip/chain/ens/AgentTerms"
import { erc8004Abi } from "@bluechip/chain/ens/Erc8004"
import { checkHandle } from "@bluechip/chain/ens/Handle"
import { specTerms } from "@bluechip/chain/policies/Terms"
import { agentArtSeed } from "@bluechip/domain/art/Art"
import { NotFound, Unavailable } from "@bluechip/domain/Errors"
import type { Address, AgentId, UserId } from "@bluechip/domain/Ids"
import {
  AGENT_ID_METADATA,
  agentLabel,
  AgentNameInfo,
  agentNameOf,
  type AgentNameStatus,
  AgentProfile,
  AgentRecords,
  agentRecords,
  checkAgent
} from "@bluechip/domain/names/AgentName"
import {
  agentRegistrationKey,
  Erc8004Listing,
  parseListingRef,
  registrationUriOf,
  Reputation
} from "@bluechip/domain/names/Erc8004"
import { NAME_PARENT, NameRecords, NameRefused } from "@bluechip/domain/names/Name"
import { ProfileRecords } from "@bluechip/domain/names/Profile"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { describeSpec } from "@bluechip/domain/policies/Catalog"
import { copyFit, CopyPreview } from "@bluechip/domain/policies/Copy"
import { OFFERED_AGGREGATORS, type Venue } from "@bluechip/domain/policies/Venues"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import type { Hex } from "viem"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { accounts } from "../accounts/tables.ts"
import { contractsOf } from "../agents/AgentSessions.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { COINS, NameRecord, NameRegistry } from "./NameRegistry.ts"

/** Agents' names under their account's. */
export class AgentNames extends Context.Service<AgentNames, {
  /** The account's agents' names, by agent id. */
  readonly namesOf: (userId: UserId) => Effect.Effect<Record<string, string>, Unavailable>
  /** Gives the agent a name (`on`) or deletes it; `NotFound` for an agent not the user's, or no account name. */
  readonly setOn: (
    userId: UserId,
    agentId: AgentId,
    on: boolean
  ) => Effect.Effect<AgentNameInfo, NotFound | Unavailable>
  /**
   * Checks a label the user chose for a new agent's name (`stock-picker` of `stock-picker.alice.bchip.eth`), answering
   * it as ENSIP-15 normalises it; `NameRefused` when it breaks a rule or one of their agents has it. `null` without a
   * name of their own, when there's nothing to choose.
   */
  readonly checkLabel: (userId: UserId, label: string) => Effect.Effect<string | null, NameRefused | Unavailable>
  /**
   * Moves an agent's name to another label under the account's (`fast-mover` for `fast-mover.alice.bchip.eth`), its
   * records and listing with it, whenever its owner likes; `NameRefused` for a label that breaks a rule or another of
   * their agents has, `NotFound` for an agent not theirs or one without a name.
   */
  readonly rename: (
    userId: UserId,
    agentId: AgentId,
    label: string
  ) => Effect.Effect<AgentNameInfo, NotFound | NameRefused | Unavailable>
  /** Keeps a checked label for a new agent until it's locked and named. */
  readonly keepLabel: (agentId: string, label: string) => Effect.Effect<void>
  /**
   * Writes the agent's records from the chain; creates its name only with `create` (public by default), and sets
   * whether it's public with `public` (else it stays as it was).
   */
  readonly sync: (
    agentId: string,
    options: {
      readonly create: boolean
      readonly public?: boolean | undefined
      /** Its ERC-8004 listing's reference (`listingRef`), once listed; else it keeps what it had. */
      readonly listing?: string | undefined
    }
  ) => Effect.Effect<void, Unavailable>
  /** Makes the agent public or not; `NotFound` for an agent not the user's, or one without a name. */
  readonly setPublic: (
    userId: UserId,
    agentId: AgentId,
    on: boolean
  ) => Effect.Effect<void, NotFound | Unavailable>
  /** A public agent's spec, served only when it hashes to the terms its name holds; `NotFound` otherwise. */
  readonly spec: (
    label: string
  ) => Effect.Effect<{ readonly spec: AgentSpec; readonly template: string | null }, NotFound | Unavailable>
  /** A public bluechip agent, ready to copy into the user's account, checked against Base and fitted to it. */
  readonly copyPreview: (name: string) => Effect.Effect<CopyPreview, NotFound | Unavailable>
  /** Deletes the agent's name. */
  readonly remove: (userId: UserId, agentId: string) => Effect.Effect<void, Unavailable>
  /** Moves the account's agents' names under `handle`, or deletes them with `null`. */
  readonly rehome: (userId: UserId, handle: string | null) => Effect.Effect<void, Unavailable>
  /** An agent's public profile, checked against Base. */
  readonly profile: (label: string) => Effect.Effect<AgentProfile, NotFound | Unavailable>
}>()("@bluechip/server/AgentNames") {
  static readonly layer = Layer.effect(
    AgentNames,
    Effect.gen(function*() {
      const registry = yield* NameRegistry
      const store = yield* AgentStore
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const db = yield* Database
      const config = yield* AppConfig
      const audit = yield* AuditLog
      const events = yield* EventLog
      const analytics = yield* Analytics
      const redis = yield* Redis.Redis

      // A label chosen at creation waits here, not in the database: names live only in Namespace.
      const chosenKey = (agentId: string) => `${VALKEY_PREFIX}names:agent-label:${agentId}`
      const CHOSEN_SECONDS = 30 * 24 * 60 * 60

      const accountOf = (userId: string) =>
        db.select({ address: accounts.address }).from(accounts)
          .where(eq(accounts.userId, userId as `user_${string}`))
          .pipe(Effect.orDie, Effect.map(([row]) => row?.address as Address | undefined))

      const isAgent = (record: NameRecord) => record.texts[NameRecords.kind] === "agent"

      // The account's handle (its name's label) and every name it owns, from Namespace.
      const ownedOf = Effect.fnUntraced(function*(userId: string) {
        const account = yield* accountOf(userId)
        if (account === undefined) return { account, handle: null, records: [] as ReadonlyArray<NameRecord> }
        const records = yield* registry.ownedBy(account)
        const own = records.find((record) => record.texts[NameRecords.kind] === "account")
        return { account, handle: own?.label ?? null, records }
      })

      // What Base holds for a session: its configuration's pointer and the hash of its terms; `null` where unread.
      const onchain = (input: { account: Address; permissionId: string; guard: string; rules: string }) => {
        const agentConfigs = deployment.contracts.versions[input.rules]?.agentConfigs
        if (agentConfigs === undefined) return Effect.succeed({ config: null, terms: null })
        const reads = agentTermsReads({
          account: input.account as Hex,
          permissionId: input.permissionId as Hex,
          guard: input.guard as Hex,
          agentConfigs
        })
        return chain.use("agent terms", async (client) => {
          const config = await client.readContract(reads.config)
          const terms = await client.readContract(reads.terms(config))
          return { config: config as string, terms: terms as string }
        }).pipe(Effect.orElseSucceed(() => ({ config: null, terms: null })))
      }

      const stockName = (symbol: string) => deployment.stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol

      // An agent's spec and the terms it hashes to on the contracts its session runs.
      const sessionSpec = Effect.fnUntraced(function*(agentId: string) {
        const { agent, session } = yield* store.tradingState(agentId)
        if (agent === undefined || session === undefined) return undefined
        return { agent, session, terms: specTerms(deployment, session.spec, contractsOf(session)) }
      })

      const checkLabel = Effect.fn("AgentNames.checkLabel")(function*(userId: UserId, input: string) {
        const { handle, problem } = checkHandle(input)
        if (problem !== null) return yield* new NameRefused({ reason: problem, nextChangeAt: null })
        const owned = yield* ownedOf(userId)
        if (owned.handle === null) return null
        const taken = owned.records.some((record) => isAgent(record) && record.label === `${handle}.${owned.handle}`)
        if (taken) return yield* new NameRefused({ reason: "taken", nextChangeAt: null })
        return handle
      })

      const keepLabel = (agentId: string, label: string) =>
        redis.send("SET", chosenKey(agentId), label, "EX", String(CHOSEN_SECONDS)).pipe(Effect.ignore)

      const sync = Effect.fn("AgentNames.sync")(function*(
        agentId: string,
        options: {
          readonly create: boolean
          readonly public?: boolean | undefined
          readonly listing?: string | undefined
        }
      ) {
        const { agent, session } = yield* store.tradingState(agentId)
        if (agent === undefined) return
        const { account, handle, records } = yield* ownedOf(agent.userId)
        if (account === undefined || handle === null) return

        const existing = records.find((record) => isAgent(record) && record.metadata?.[AGENT_ID_METADATA] === agentId)
        if (existing === undefined && !options.create) return
        if (agent.status === "removed") {
          if (existing !== undefined) yield* registry.remove(existing.label)
          return
        }
        if (session?.permissionId === null || session?.permissionId === undefined || session.validUntil === null) {
          return
        }

        const read = yield* onchain({
          account,
          permissionId: session.permissionId,
          guard: session.tradeGuard,
          rules: session.contractsVersion
        })
        // Base not answering holds the name back to be tried again, never written without the chain's values.
        if (read.config === null || read.terms === null) {
          return yield* new Unavailable({ dependency: "chain", retryAfterSeconds: 5 })
        }

        const taken = new Set(records.map((record) => record.label))
        const chosen = existing === undefined ?
          yield* redis.send<string | null>("GET", chosenKey(agentId)).pipe(Effect.orElseSucceed(() => null)) :
          null
        const label = existing?.label ??
          (chosen !== null && !taken.has(`${chosen}.${handle}`)
            ? `${chosen}.${handle}`
            : agentLabel(agent.name, handle, taken))
        const status: AgentNameStatus = agent.status === "expired" ? "expired" : agent.paused ? "paused" : "active"
        const isPublic = options.public ?? (existing === undefined || existing.texts[AgentRecords.public] === "1")
        // Its ERC-8004 listing outlives a rewrite; ENSIP-25's record vouches for it only while the agent is public.
        const listing = options.listing ?? existing?.texts[AgentRecords.erc8004]
        const listed = listing === undefined ? null : parseListingRef(listing)
        const listingRecords = listing === undefined ? {} : {
          [AgentRecords.erc8004]: listing,
          ...(listed === null || !isPublic ?
            {} :
            { [agentRegistrationKey(listed.chainId, listed.registry, listed.agentId)]: "1" })
        }
        yield* registry.put(
          new NameRecord({
            label,
            addresses: Object.fromEntries(COINS[registry.network].map((coin) => [String(coin), account])),
            texts: {
              ...agentRecords({
                label,
                accountName: `${handle}.${NAME_PARENT}`,
                accountAddress: account,
                sessionKey: session.sessionKey,
                chainId: deployment.chainId,
                permissionId: session.permissionId,
                config: read.config,
                terms: read.terms,
                guard: session.tradeGuard,
                rules: session.contractsVersion,
                status,
                lockedUntil: DateTime.formatIso(session.validUntil),
                siteUrl: config.publicOrigin,
                artUrl: config.apiOrigin,
                artSeed: agentArtSeed(account, agent.lane),
                published: isPublic ?
                  {
                    sentences: describeSpec(session.spec, stockName).can,
                    template: agent.templateId ?? "custom"
                  } :
                  null
              }),
              ...listingRecords
            },
            metadata: { [AGENT_ID_METADATA]: agentId },
            owner: account
          })
        )
        // Its name made, once: whether its owner chose the label or it was made from the agent's name.
        if (existing === undefined) {
          yield* analytics.capture(agent.userId as UserId, { _tag: "agent_named", chosen: chosen !== null }, {
            id: `${agentId}:named:${label}`,
            at: yield* DateTime.now
          })
        }
      })

      const remove = Effect.fn("AgentNames.remove")(function*(userId: UserId, agentId: string) {
        const { records } = yield* ownedOf(userId)
        const existing = records.find((record) => isAgent(record) && record.metadata?.[AGENT_ID_METADATA] === agentId)
        if (existing !== undefined) yield* registry.remove(existing.label)
      })

      const namesOf = Effect.fn("AgentNames.namesOf")(function*(userId: UserId) {
        const { records } = yield* ownedOf(userId)
        return Object.fromEntries(
          records.flatMap((record) => {
            const agentId = record.metadata?.[AGENT_ID_METADATA]
            return isAgent(record) && agentId !== undefined ? [[agentId, agentNameOf(record.label)]] : []
          })
        )
      })

      const setOn = Effect.fn("AgentNames.setOn")(function*(userId: UserId, agentId: AgentId, on: boolean) {
        const agent = yield* store.get(agentId as `agent_${string}`)
        if (agent === undefined || agent.userId !== userId) {
          return yield* new NotFound({ resource: "agent", id: agentId })
        }
        if (on) {
          const { handle } = yield* ownedOf(userId)
          if (handle === null) return yield* new NotFound({ resource: "name", id: userId })
          yield* sync(agentId, { create: true })
        } else {
          yield* remove(userId, agentId)
        }
        const names = yield* namesOf(userId)
        return new AgentNameInfo({ agentId, name: names[agentId] ?? null })
      })

      const rehome = Effect.fn("AgentNames.rehome")(function*(userId: UserId, handle: string | null) {
        const { records } = yield* ownedOf(userId)
        for (const record of records.filter(isAgent)) {
          if (handle !== null) {
            const label = `${record.label.slice(0, record.label.indexOf("."))}.${handle}`
            yield* registry.put(
              new NameRecord({
                ...record,
                label,
                texts: {
                  ...record.texts,
                  [AgentRecords.account]: `${handle}.${NAME_PARENT}`,
                  [AgentRecords.url]: `${config.publicOrigin}/agent/${label}`
                }
              })
            )
          }
          yield* registry.remove(record.label)
        }
      })

      const profile = Effect.fn("AgentNames.profile")(function*(label: string) {
        const found = yield* registry.get(label)
        if (Option.isNone(found) || !isAgent(found.value)) return yield* new NotFound({ resource: "agent", id: label })
        const { texts } = found.value
        const text = (key: string) => texts[key] ?? null
        const account = found.value.owner ?? found.value.addresses["60"] ?? null
        if (account === null) return yield* new NotFound({ resource: "agent", id: label })

        const claimed = { config: text(AgentRecords.config), terms: text(AgentRecords.terms) }
        const permission = text(AgentRecords.permission)
        const guard = text(AgentRecords.guard)
        const rules = text(AgentRecords.rules)
        const read = permission === null || guard === null || rules === null ||
            text(AgentRecords.chain) !== String(deployment.chainId) ?
          { config: null, terms: null } :
          yield* onchain({ account: account as Address, permissionId: permission, guard, rules })
        const name = agentNameOf(label)

        return new AgentProfile({
          name,
          label,
          accountName: text(AgentRecords.account) ?? "",
          account,
          sessionKey: text(AgentRecords.sessionKey) ?? "",
          chainId: Number(text(AgentRecords.chain) ?? deployment.chainId),
          status: (text(AgentRecords.status) ?? "active") as AgentNameStatus,
          lockedUntil: text(AgentRecords.lockedUntil),
          rules: rules ?? "",
          guard: guard ?? "",
          config: claimed.config ?? "",
          terms: claimed.terms ?? "",
          permission: permission ?? "",
          avatar: text(AgentRecords.avatar) ?? "",
          header: text(AgentRecords.header) ?? "",
          check: checkAgent(claimed, read),
          accountProfile: yield* accountIsPublic(label),
          ...yield* publicPart(found.value),
          ...yield* listingPart(found.value)
        })
      })

      // Whether the account the agent's name is under has a public profile to link to.
      const accountIsPublic = (label: string) =>
        registry.get(label.slice(label.indexOf(".") + 1)).pipe(
          Effect.map((account) => Option.isSome(account) && account.value.texts[ProfileRecords.profile] === "1"),
          Effect.orElseSucceed(() => false)
        )

      // Where a listed agent's registration file is served: by its art seed, its account's address and its lane.
      const registrationUri = Effect.fnUntraced(function*(record: NameRecord) {
        const agentId = record.metadata?.[AGENT_ID_METADATA]
        const account = record.texts[AgentRecords.accountAddress]
        if (agentId === undefined || account === undefined) return null
        const agent = yield* store.get(agentId as `agent_${string}`)
        return agent === undefined ? null : registrationUriOf(config.apiOrigin, agentArtSeed(account, agent.lane))
      })

      // A listed agent's ERC-8004 entry, whether ENSIP-25's record on its name vouches for it, and its feedback.
      const listingPart = Effect.fnUntraced(function*(record: NameRecord) {
        const listed = parseListingRef(record.texts[AgentRecords.erc8004] ?? "")
        if (listed === null) return { erc8004: null, reputation: null }
        const ensip25 =
          (record.texts[agentRegistrationKey(listed.chainId, listed.registry, listed.agentId)] ?? "") !== ""
        const erc8004 = new Erc8004Listing({
          agentId: listed.agentId,
          registry: `eip155:${listed.chainId}:${listed.registry}`,
          active: record.texts[AgentRecords.public] === "1" && record.texts[AgentRecords.status] === "active",
          ensip25,
          registrationUri: yield* registrationUri(record)
        })
        const reputationRegistry = deployment.erc8004?.reputationRegistry
        if (reputationRegistry === undefined || listed.chainId !== deployment.chainId) {
          return { erc8004, reputation: null }
        }
        const reputation = yield* chain.use("agent reputation", async (client) => {
          const id = BigInt(listed.agentId)
          const clients = await client.readContract({
            address: reputationRegistry,
            abi: erc8004Abi,
            functionName: "getClients",
            args: [id]
          })
          if (clients.length === 0) return new Reputation({ count: 0, average: null })
          const [count, value, decimals] = await client.readContract({
            address: reputationRegistry,
            abi: erc8004Abi,
            functionName: "getSummary",
            args: [id, clients, "", ""]
          })
          return new Reputation({
            count: Number(count),
            average: count === BigInt(0) ? null : Number(value) / 10 ** decimals
          })
        }).pipe(Effect.orElseSucceed(() => null))
        return { erc8004, reputation }
      })

      // What a public agent's profile adds: its rules in words, and whether its spec hashes to its terms record.
      const publicPart = Effect.fnUntraced(function*(record: NameRecord) {
        const none = { public: false, can: [], never: [], specVerified: false }
        const agentId = record.metadata?.[AGENT_ID_METADATA]
        if (record.texts[AgentRecords.public] !== "1" || agentId === undefined) return none
        const found = yield* sessionSpec(agentId)
        if (found === undefined) return { ...none, public: true }
        const description = describeSpec(found.session.spec, stockName)
        const claimed = record.texts[AgentRecords.terms] ?? ""
        return {
          public: true,
          can: description.can,
          never: description.never,
          specVerified: found.terms.toLowerCase() === claimed.toLowerCase()
        }
      })

      const setPublic = Effect.fn("AgentNames.setPublic")(function*(userId: UserId, agentId: AgentId, on: boolean) {
        const { records } = yield* ownedOf(userId)
        const existing = records.find((record) => isAgent(record) && record.metadata?.[AGENT_ID_METADATA] === agentId)
        if (existing === undefined) return yield* new NotFound({ resource: "name", id: agentId })
        if ((existing.texts[AgentRecords.public] === "1") === on) return
        yield* sync(agentId, { create: false, public: on })

        const name = agentNameOf(existing.label)
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* audit.record(tx, {
              userId,
              actor: "user",
              via: "web",
              action: on ? "agent.publish" : "agent.unpublish",
              target: { type: "agent", id: agentId },
              outcome: "allowed",
              summary: on ? `Made ${name} public` : `Made ${name} private`
            })
            yield* events.append(tx, { _tag: on ? "AgentPublished" : "AgentUnpublished", agentId }, {
              userId,
              account: null
            })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        yield* analytics.capture(userId, { _tag: "agent_made_public", public: on }, {
          id: `${agentId}:${on ? "public" : "private"}:${DateTime.formatIso(yield* DateTime.now)}`,
          at: yield* DateTime.now
        })
      })

      const rename = Effect.fn("AgentNames.rename")(function*(userId: UserId, agentId: AgentId, input: string) {
        const agent = yield* store.get(agentId as `agent_${string}`)
        if (agent === undefined || agent.userId !== userId) {
          return yield* new NotFound({ resource: "agent", id: agentId })
        }
        const owned = yield* ownedOf(userId)
        const current = owned.records.find((record) =>
          isAgent(record) && record.metadata?.[AGENT_ID_METADATA] === agentId
        )
        if (owned.handle === null || current === undefined) {
          return yield* new NotFound({ resource: "agentName", id: agentId })
        }
        const { handle: label, problem } = checkHandle(input)
        if (problem !== null) return yield* new NameRefused({ reason: problem, nextChangeAt: null })
        const next = `${label}.${owned.handle}`
        if (next === current.label) return new AgentNameInfo({ agentId, name: agentNameOf(next) })
        if (owned.records.some((record) => record.label === next)) {
          return yield* new NameRefused({ reason: "taken", nextChangeAt: null })
        }

        // The same records under the new label, the ones that name it pointing there; then the old name goes.
        const texts = current.texts
        yield* registry.put(
          new NameRecord({
            ...current,
            label: next,
            texts: {
              ...texts,
              [AgentRecords.url]: `${config.publicOrigin}/agent/${next}`,
              ...(texts[AgentRecords.spec] === undefined ?
                {} :
                { [AgentRecords.spec]: `${config.apiOrigin}/api/public/agents/${next}/spec` })
            }
          })
        )
        yield* registry.remove(current.label)

        const [from, to] = [agentNameOf(current.label), agentNameOf(next)]
        yield* db.transaction((tx) =>
          audit.record(tx, {
            userId,
            actor: "user",
            via: "web",
            action: "agent.rename",
            target: { type: "agent", id: agentId },
            outcome: "allowed",
            summary: `Renamed ${from} to ${to}`,
            changes: { from, to }
          })
        ).pipe(Effect.orDie)
        return new AgentNameInfo({ agentId, name: to })
      })

      const spec = Effect.fn("AgentNames.spec")(function*(label: string) {
        const found = yield* registry.get(label)
        if (Option.isNone(found) || !isAgent(found.value) || found.value.texts[AgentRecords.public] !== "1") {
          return yield* new NotFound({ resource: "agent", id: label })
        }
        const agentId = found.value.metadata?.[AGENT_ID_METADATA]
        const session = agentId === undefined ? undefined : yield* sessionSpec(agentId)
        const claimed = found.value.texts[AgentRecords.terms] ?? ""
        if (session === undefined || session.terms.toLowerCase() !== claimed.toLowerCase()) {
          return yield* new NotFound({ resource: "agent", id: label })
        }
        return { spec: session.session.spec, template: session.agent.templateId }
      })

      const copyPreview = Effect.fn("AgentNames.copyPreview")(function*(name: string) {
        const typed = name.trim().toLowerCase()
        const label = typed.endsWith(`.${NAME_PARENT}`) ? typed.slice(0, -(NAME_PARENT.length + 1)) : typed
        const profiled = yield* profile(label)
        if (!profiled.public || !profiled.specVerified || profiled.check.status !== "verified") {
          return yield* new NotFound({ resource: "agent", id: label })
        }
        const published = yield* spec(label)
        const offered: ReadonlyArray<Venue> = deployment.network === "sepolia" ?
          ["pools"] :
          ["pools", ...OFFERED_AGGREGATORS]
        const fitted = copyFit(published.spec, {
          offered,
          newerRules: profiled.rules !== deployment.contracts.current
        })
        return new CopyPreview({
          from: profiled.name,
          accountName: profiled.accountName,
          agentName: label.slice(0, label.indexOf(".")),
          template: published.template,
          spec: fitted.spec,
          verified: true,
          changes: fitted.changes
        })
      })

      return AgentNames.of({
        namesOf,
        setOn,
        sync,
        remove,
        rehome,
        profile,
        setPublic,
        spec,
        copyPreview,
        checkLabel,
        keepLabel,
        rename
      })
    })
  )
}
