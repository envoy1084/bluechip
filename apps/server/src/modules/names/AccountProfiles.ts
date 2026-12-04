// An account's public profile (`/u/alice`), kept as records on its name in Namespace like everything about names:
// whether it's public, its bio, and whether it shows what the account holds. Read by anyone from the name and the
// chain (what it holds in whole percents, never dollars, and its public agents with their checks against Base),
// cached for a minute. An admin may clear a bio or delete a name, with a reason, in the user's audit log.
import { accountArtSeed } from "@bluechip/domain/art/Art"
import type { CurrentAdmin } from "@bluechip/domain/Auth"
import { Forbidden, NotFound, type Unavailable } from "@bluechip/domain/Errors"
import { type Address, Address as AddressSchema, type UserId } from "@bluechip/domain/Ids"
import { NAME_PARENT, NameRecords } from "@bluechip/domain/names/Name"
import {
  AccountProfile,
  allocationOf,
  bioProblem,
  normalizeBio,
  ProfileAgent,
  ProfileRecords,
  ProfileRefused,
  ProfileSettings
} from "@bluechip/domain/names/Profile"
import { eq, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { accounts, users } from "../accounts/tables.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { MarketPrices } from "../market/MarketPrices.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { valueHoldings } from "../portfolio/Valuation.ts"
import { AgentNames } from "./AgentNames.ts"
import { NameRecord, NameRegistry } from "./NameRegistry.ts"
import { Names } from "./Names.ts"

const CACHE_SECONDS = 60

/** Public profiles of accounts. */
export class AccountProfiles extends Context.Service<AccountProfiles, {
  /** Your profile's settings: off, with no bio, until you make it public. */
  readonly settings: (userId: UserId) => Effect.Effect<ProfileSettings, Unavailable>
  /** Saves your profile's settings on your name; `ProfileRefused` for a bio that breaks a rule, or no name. */
  readonly set: (
    userId: UserId,
    settings: ProfileSettings
  ) => Effect.Effect<ProfileSettings, ProfileRefused | Unavailable>
  /** An account's public profile by its handle; `NotFound` when there's no such name or it isn't public. */
  readonly profile: (handle: string) => Effect.Effect<AccountProfile, NotFound | Unavailable>
  /** An admin clears a user's bio or deletes their name, with a reason. */
  readonly moderate: (
    admin: CurrentAdmin["Service"],
    userId: UserId,
    remove: "bio" | "name",
    reason: string
  ) => Effect.Effect<void, NotFound | Forbidden | Unavailable>
}>()("@bluechip/server/AccountProfiles") {
  static readonly layer = Layer.effect(
    AccountProfiles,
    Effect.gen(function*() {
      const db = yield* Database
      const registry = yield* NameRegistry
      const names = yield* Names
      const agentNames = yield* AgentNames
      const store = yield* AgentStore
      const balances = yield* AccountBalances
      const market = yield* MarketPrices
      const redis = yield* Redis.Redis
      const audit = yield* AuditLog
      const events = yield* EventLog
      const analytics = yield* Analytics
      const config = yield* AppConfig

      const cacheKey = (handle: string) => `${VALKEY_PREFIX}profiles:${handle}`
      const cacheCodec = Schema.fromJsonString(AccountProfile)
      const forget = (handle: string) => redis.send("DEL", cacheKey(handle)).pipe(Effect.ignore)

      const accountOf = (userId: UserId) =>
        db.select({ address: accounts.address }).from(accounts)
          .where(eq(accounts.userId, userId as `user_${string}`))
          .pipe(Effect.orDie, Effect.map(([row]) => row === undefined ? undefined : AddressSchema.make(row.address)))

      // The user's own account name's record, if they have one.
      const recordOf = Effect.fnUntraced(function*(userId: UserId) {
        const account = yield* accountOf(userId)
        if (account === undefined) return undefined
        const owned = yield* registry.ownedBy(account)
        return owned.find((record) => record.texts[NameRecords.kind] === "account")
      })

      const settingsOf = (record: NameRecord | undefined) =>
        new ProfileSettings({
          public: record?.texts[ProfileRecords.profile] === "1",
          bio: normalizeBio(record?.texts[ProfileRecords.description] ?? null),
          allocation: record?.texts[ProfileRecords.allocation] === "1"
        })

      const settings = Effect.fn("AccountProfiles.settings")(function*(userId: UserId) {
        return settingsOf(yield* recordOf(userId))
      })

      // Writes the profile's records on the name, leaving its others as they are.
      const write = (record: NameRecord, next: ProfileSettings) => {
        const {
          [ProfileRecords.profile]: _profile,
          [ProfileRecords.allocation]: _allocation,
          [ProfileRecords.description]: _description,
          [ProfileRecords.url]: _url,
          ...rest
        } = record.texts
        return registry.put(
          new NameRecord({
            ...record,
            texts: {
              ...rest,
              ...(next.bio === null ? {} : { [ProfileRecords.description]: next.bio }),
              ...(next.public ?
                {
                  [ProfileRecords.profile]: "1",
                  [ProfileRecords.url]: `${config.publicOrigin}/u/${record.label}`,
                  ...(next.allocation ? { [ProfileRecords.allocation]: "1" } : {})
                } :
                {})
            }
          })
        )
      }

      const set = Effect.fn("AccountProfiles.set")(function*(userId: UserId, wanted: ProfileSettings) {
        const bio = normalizeBio(wanted.bio)
        const problem = bio === null ? null : bioProblem(bio)
        if (problem !== null) return yield* new ProfileRefused({ reason: problem })
        const record = yield* recordOf(userId)
        if (record === undefined) return yield* new ProfileRefused({ reason: "noName" })

        const before = settingsOf(record)
        const next = new ProfileSettings({ public: wanted.public, bio, allocation: wanted.allocation })
        if (before.public === next.public && before.bio === next.bio && before.allocation === next.allocation) {
          return before
        }
        yield* write(record, next)

        const name = `${record.label}.${NAME_PARENT}`
        const tag = next.public === before.public ?
          "ProfileUpdated" as const :
          next.public ?
          "ProfilePublished" as const :
          "ProfileHidden" as const
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* audit.record(tx, {
              userId,
              actor: "user",
              via: "web",
              action: "name.profile",
              target: { type: "name", id: name },
              outcome: "allowed",
              summary: tag === "ProfilePublished" ?
                "Made the public profile public" :
                tag === "ProfileHidden" ?
                "Hid the public profile" :
                "Changed the public profile",
              changes: { public: next.public, bio: next.bio, allocation: next.allocation }
            })
            yield* events.append(tx, { _tag: tag, name }, { userId, account: record.owner as Address })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        yield* forget(record.label)
        if (next.public !== before.public || next.allocation !== before.allocation) {
          yield* analytics.capture(userId, {
            _tag: "profile_published",
            public: next.public,
            allocation: next.public && next.allocation
          }, { id: `${userId}:profile:${next.public}:${next.allocation}`, at: yield* DateTime.now })
        }
        return next
      })

      // The account's public agents, each with its check against Base.
      const agentsOf = Effect.fnUntraced(function*(userId: UserId) {
        const named = yield* agentNames.namesOf(userId)
        const listed = yield* Effect.forEach(Object.entries(named), ([agentId, name]) =>
          Effect.gen(function*() {
            const label = name.slice(0, -(NAME_PARENT.length + 1))
            const agent = yield* agentNames.profile(label).pipe(Effect.option)
            if (Option.isNone(agent) || !agent.value.public) return []
            const row = yield* store.get(agentId as `agent_${string}`)
            return [
              new ProfileAgent({
                name: row?.name ?? label,
                label,
                avatar: agent.value.avatar,
                status: agent.value.status,
                verified: agent.value.check.status === "verified",
                listed: agent.value.erc8004 !== null
              })
            ]
          }), { concurrency: 4 })
        return listed.flat()
      })

      const build = Effect.fnUntraced(function*(handle: string) {
        const found = yield* registry.get(handle)
        if (
          Option.isNone(found) || found.value.texts[NameRecords.kind] !== "account" ||
          found.value.texts[ProfileRecords.profile] !== "1"
        ) {
          return yield* new NotFound({ resource: "profile", id: handle })
        }
        const record = found.value
        if (record.owner == null) return yield* new NotFound({ resource: "profile", id: handle })
        const account = AddressSchema.make(record.owner)
        const [owner] = yield* db.select({ userId: accounts.userId, since: users.createdAt }).from(accounts)
          .innerJoin(users, eq(users.id, accounts.userId))
          .where(sql`lower(${accounts.address}) = ${account.toLowerCase()}`)
          .pipe(Effect.orDie)
        if (owner === undefined) return yield* new NotFound({ resource: "profile", id: handle })

        const allocation = record.texts[ProfileRecords.allocation] !== "1" ? null : yield* Effect.gen(function*() {
          const holdings = yield* balances.of(account as `0x${string}`)
          return allocationOf(valueHoldings(holdings, yield* market.prices, yield* DateTime.now))
        }).pipe(Effect.orElseSucceed(() => null))
        const seed = accountArtSeed(account)

        return new AccountProfile({
          name: `${handle}.${NAME_PARENT}`,
          handle,
          account,
          avatar: record.texts["avatar"] ?? `${config.apiOrigin}/art/butterfly/${seed}.png`,
          header: record.texts["header"] ?? `${config.apiOrigin}/art/header/${seed}.png`,
          bio: normalizeBio(record.texts[ProfileRecords.description] ?? null),
          since: owner.since,
          allocation,
          agents: yield* agentsOf(owner.userId as UserId)
        })
      })

      const profile = Effect.fn("AccountProfiles.profile")(function*(input: string) {
        const handle = input.trim().toLowerCase()
        const cached = yield* redis.send<string | null>("GET", cacheKey(handle)).pipe(
          Effect.flatMap((value) =>
            value === null
              ? Effect.succeedNone
              : Schema.decodeUnknownEffect(cacheCodec)(value).pipe(Effect.map(Option.some))
          ),
          Effect.orElseSucceed(() => Option.none<AccountProfile>())
        )
        if (Option.isSome(cached)) return cached.value

        const built = yield* build(handle)
        yield* Schema.encodeEffect(cacheCodec)(built).pipe(
          Effect.flatMap((value) => redis.send("SET", cacheKey(handle), value, "EX", String(CACHE_SECONDS))),
          Effect.ignore
        )
        return built
      })

      const moderate = Effect.fn("AccountProfiles.moderate")(function*(
        admin: CurrentAdmin["Service"],
        userId: UserId,
        remove: "bio" | "name",
        reason: string
      ) {
        if (admin.role !== "admin") return yield* new Forbidden()
        const record = yield* recordOf(userId)
        if (record === undefined) return yield* new NotFound({ resource: "name", id: userId })
        if (remove === "name") {
          yield* names.release(userId, { adminId: admin.id, reason })
          return yield* forget(record.label)
        }

        const before = settingsOf(record)
        yield* write(record, new ProfileSettings({ ...before, bio: null }))
        const name = `${record.label}.${NAME_PARENT}`
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* audit.record(tx, {
              userId,
              actor: "admin",
              actorId: admin.id,
              via: "admin",
              action: "name.bioRemoved",
              target: { type: "name", id: name },
              outcome: "allowed",
              reason,
              summary: "Removed the public profile's bio"
            })
            yield* events.append(tx, { _tag: "ProfileUpdated", name }, { userId, account: record.owner as Address })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        yield* forget(record.label)
      })

      return AccountProfiles.of({ settings, set, profile, moderate })
    })
  )
}
