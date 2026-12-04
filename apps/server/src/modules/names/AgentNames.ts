// Agents' names: `momentum.alice.bchip.eth`, a label with a dot under bchip.eth, in Namespace like every name (nothing
// is stored here). Its records tie it to what Base enforces: the configuration and terms are read from the chain for
// the agent's session, never taken from what bluechip meant to install. Its private metadata (`bluechip.agentId`)
// finds it from the agent. A lock or the account claiming a name creates agents' names; every later event only updates
// a name that exists, so one its owner turned off stays off. The account's name changing moves them; releasing it, or
// removing the agent, deletes them.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { agentTermsReads } from "@bluechip/chain/ens/AgentTerms"
import { agentArtSeed } from "@bluechip/domain/art/Art"
import { NotFound, type Unavailable } from "@bluechip/domain/Errors"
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
import { NAME_PARENT, NameRecords } from "@bluechip/domain/names/Name"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type { Hex } from "viem"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { accounts } from "../accounts/tables.ts"
import { AgentStore } from "../agents/AgentStore.ts"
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
  /** Writes the agent's records from the chain; creates its name only with `create`. */
  readonly sync: (agentId: string, options: { readonly create: boolean }) => Effect.Effect<void, Unavailable>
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

      const sync = Effect.fn("AgentNames.sync")(function*(agentId: string, options: { readonly create: boolean }) {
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
        if (read.config === null || read.terms === null) {
          return yield* Effect.logWarning("An agent's name waits: Base didn't answer its configuration").pipe(
            Effect.annotateLogs({ "agent.id": agentId })
          )
        }

        const taken = new Set(records.map((record) => record.label))
        const label = existing?.label ?? agentLabel(agent.name, handle, taken)
        const status: AgentNameStatus = agent.status === "expired" ? "expired" : agent.paused ? "paused" : "active"
        yield* registry.put(
          new NameRecord({
            label,
            addresses: Object.fromEntries(COINS[registry.network].map((coin) => [String(coin), account])),
            texts: agentRecords({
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
              artSeed: agentArtSeed(account, agent.lane)
            }),
            metadata: { [AGENT_ID_METADATA]: agentId },
            owner: account
          })
        )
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
          check: checkAgent(claimed, read)
        })
      })

      return AgentNames.of({ namesOf, setOn, sync, remove, rehome, profile })
    })
  )
}
