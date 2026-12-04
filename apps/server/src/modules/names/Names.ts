// An account's name under bchip.eth (`alice.bchip.eth`), read and written in Namespace only (`NameRegistry`): the
// account's address is the only key, so nothing about names is stored here. A name carries the account's address on
// the network's coins, `owner` the account (how a user's name is found again) and bluechip's records: its kind and
// when it was claimed. Replaced or released, it is deleted, records and all, and anyone may claim it again. Namespace's
// create
// replaces a name that exists, so a claim holds a lock on its handle (a transaction's advisory lock, which stores
// nothing) while it checks and writes.
import { checkHandle } from "@bluechip/chain/ens/Handle"
import { accountArtSeed } from "@bluechip/domain/art/Art"
import { NotFound, type Unavailable } from "@bluechip/domain/Errors"
import { type Address, Address as AddressSchema, type UserId } from "@bluechip/domain/Ids"
import { suggestHandles } from "@bluechip/domain/names/Handle"
import {
  AccountName,
  HandleCheck,
  NAME_PARENT,
  NameRecords,
  NameRefused,
  nextChangeAt
} from "@bluechip/domain/names/Name"
import { ProfileRecords } from "@bluechip/domain/names/Profile"
import { eq, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { accounts, users } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { COINS, NameRecord, NameRegistry } from "./NameRegistry.ts"

const CACHE_SECONDS = 60
const SUGGESTIONS = 3

/** The user's name under bchip.eth. */
export class Names extends Context.Service<Names, {
  /** Whether `input` can be claimed, as ENSIP-15 normalises it. */
  readonly check: (input: string) => Effect.Effect<HandleCheck, Unavailable>
  /** Up to three free handles from the user's display name. */
  readonly suggest: (userId: UserId) => Effect.Effect<ReadonlyArray<string>, Unavailable>
  /** The user's name, `null` without one. */
  readonly mine: (userId: UserId) => Effect.Effect<AccountName | null, Unavailable>
  /** Claims `input` for the user, deleting the name they had; claiming the name they have changes nothing. */
  readonly claim: (userId: UserId, input: string) => Effect.Effect<AccountName, NameRefused | Unavailable>
  /** Deletes the user's name, which anyone may claim after; `by` an admin, with their reason. */
  readonly release: (
    userId: UserId,
    by?: { readonly adminId: string; readonly reason: string }
  ) => Effect.Effect<void, NotFound | Unavailable>
}>()("@bluechip/server/Names") {
  static readonly layer = Layer.effect(
    Names,
    Effect.gen(function*() {
      const db = yield* Database
      const registry = yield* NameRegistry
      const redis = yield* Redis.Redis
      const audit = yield* AuditLog
      const events = yield* EventLog
      const analytics = yield* Analytics
      const config = yield* AppConfig

      const cacheKey = (userId: UserId) => `${VALKEY_PREFIX}names:${userId}`
      const cacheCodec = Schema.fromJsonString(Schema.NullOr(AccountName))
      const forget = (userId: UserId) => redis.send("DEL", cacheKey(userId)).pipe(Effect.ignore)

      const addressOf = (userId: UserId) =>
        db.select({ address: accounts.address }).from(accounts)
          .where(eq(accounts.userId, userId as `user_${string}`))
          .pipe(
            Effect.orDie,
            Effect.flatMap(([row]) =>
              row === undefined
                ? Effect.die(new Error(`no account for ${userId}`))
                : Effect.succeed(AddressSchema.make(row.address))
            )
          )

      const toAccountName = (record: NameRecord, now: DateTime.Utc): AccountName => {
        const changedAt = DateTime.makeUnsafe(record.texts[NameRecords.changedAt] ?? 0)
        return new AccountName({
          name: `${record.label}.${NAME_PARENT}`,
          handle: record.label,
          changedAt,
          nextChangeAt: nextChangeAt(changedAt, now)
        })
      }

      // The account's own name: owned by it, and an account's (not an agent's).
      const currentOf = (address: Address) =>
        registry.ownedBy(address).pipe(
          Effect.map((records) => records.find((record) => record.texts[NameRecords.kind] === "account"))
        )

      // A changed name keeps its public profile: its records, with its page's address at the new handle.
      const profileCarried = (current: NameRecord | undefined, handle: string): Record<string, string> => {
        if (current === undefined) return {}
        const kept = Object.fromEntries(
          [ProfileRecords.profile, ProfileRecords.allocation, ProfileRecords.description].flatMap((key) => {
            const value = current.texts[key]
            return value === undefined ? [] : [[key, value]]
          })
        )
        return kept[ProfileRecords.profile] === "1" ?
          { ...kept, [ProfileRecords.url]: `${config.publicOrigin}/u/${handle}` } :
          kept
      }

      // Holds `handle` for the rest of the transaction, across every runner, so two claims of it never interleave.
      const lockHandle = (tx: Transaction, handle: string) =>
        tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`name:${handle}`}))`).pipe(Effect.orDie)

      const check = Effect.fn("Names.check")(function*(input: string) {
        const { handle, problem } = checkHandle(input)
        if (problem !== null) return new HandleCheck({ handle, status: problem })
        const existing = yield* registry.get(handle)
        return new HandleCheck({ handle, status: Option.isSome(existing) ? "taken" : "available" })
      })

      const suggest = Effect.fn("Names.suggest")(function*(userId: UserId) {
        const [row] = yield* db.select({ displayName: users.displayName }).from(users)
          .where(eq(users.id, userId as `user_${string}`)).pipe(Effect.orDie)
        const candidates = suggestHandles(row?.displayName ?? null, SUGGESTIONS * 3)
        const taken = yield* Effect.forEach(
          candidates,
          (handle) => registry.get(handle).pipe(Effect.map(Option.isSome)),
          {
            concurrency: "unbounded"
          }
        )
        return candidates.filter((_, index) => !taken[index]).slice(0, SUGGESTIONS)
      })

      const mine = Effect.fn("Names.mine")(function*(userId: UserId) {
        const cached = yield* redis.send<string | null>("GET", cacheKey(userId)).pipe(
          Effect.flatMap((value) =>
            value === null
              ? Effect.succeedNone
              : Schema.decodeUnknownEffect(cacheCodec)(value).pipe(Effect.map(Option.some))
          ),
          Effect.orElseSucceed(() => Option.none<AccountName | null>())
        )
        if (Option.isSome(cached)) return cached.value

        const now = yield* DateTime.now
        const current = yield* currentOf(yield* addressOf(userId))
        const name = current === undefined ? null : toAccountName(current, now)
        yield* Schema.encodeEffect(cacheCodec)(name).pipe(
          Effect.flatMap((value) => redis.send("SET", cacheKey(userId), value, "EX", String(CACHE_SECONDS))),
          Effect.ignore
        )
        return name
      })

      const claim = Effect.fn("Names.claim")(function*(userId: UserId, input: string) {
        const { handle, problem } = checkHandle(input)
        if (problem !== null) return yield* new NameRefused({ reason: problem, nextChangeAt: null })

        const address = yield* addressOf(userId)
        const outcome = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* lockHandle(tx, handle)
            const now = yield* DateTime.now
            const current = yield* currentOf(address)
            if (current?.label === handle) return { name: toAccountName(current, now), from: null, changed: false }

            if (Option.isSome(yield* registry.get(handle))) {
              return yield* new NameRefused({ reason: "taken", nextChangeAt: null })
            }
            const waitUntil = current === undefined ? null : toAccountName(current, now).nextChangeAt
            if (waitUntil !== null) return yield* new NameRefused({ reason: "tooSoon", nextChangeAt: waitUntil })

            const record = new NameRecord({
              label: handle,
              addresses: Object.fromEntries(COINS[registry.network].map((coin) => [String(coin), address])),
              texts: {
                [NameRecords.kind]: "account",
                [NameRecords.changedAt]: DateTime.formatIso(now),
                avatar: `${config.apiOrigin}/art/butterfly/${accountArtSeed(address)}.png`,
                header: `${config.apiOrigin}/art/header/${accountArtSeed(address)}.png`,
                ...profileCarried(current, handle)
              },
              owner: address
            })
            yield* registry.put(record)
            if (current !== undefined) yield* registry.remove(current.label)

            const name = `${handle}.${NAME_PARENT}`
            const from = current === undefined ? null : `${current.label}.${NAME_PARENT}`
            const owner = { userId, account: address }
            yield* audit.record(tx, {
              userId,
              actor: "user",
              via: "web",
              action: from === null ? "name.claim" : "name.change",
              target: { type: "name", id: name },
              outcome: "allowed",
              summary: from === null ? `Claimed ${name}` : `Changed ${from} to ${name}`,
              changes: from === null ? null : { from, to: name }
            })
            yield* events.append(
              tx,
              from === null ? { _tag: "NameClaimed", name } : { _tag: "NameChanged", from, to: name },
              owner
            )
            return { name: toAccountName(record, now), from, changed: true }
          })
        ).pipe(Effect.catchTag("SqlError", Effect.die))
        if (!outcome.changed) return outcome.name

        yield* events.wake
        yield* forget(userId)
        yield* analytics.capture(userId, { _tag: outcome.from === null ? "name_claimed" : "name_changed" }, {
          id: outcome.name.name,
          at: outcome.name.changedAt
        })
        return outcome.name
      })

      const release = Effect.fn("Names.release")(function*(
        userId: UserId,
        by?: { readonly adminId: string; readonly reason: string }
      ) {
        const address = yield* addressOf(userId)
        const released = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const current = yield* currentOf(address)
            if (current === undefined) return yield* new NotFound({ resource: "name", id: userId })
            yield* lockHandle(tx, current.label)
            yield* registry.remove(current.label)

            const name = `${current.label}.${NAME_PARENT}`
            yield* audit.record(tx, {
              userId,
              ...(by === undefined ?
                { actor: "user", via: "web" } :
                { actor: "admin", actorId: by.adminId, via: "admin", reason: by.reason }),
              action: "name.release",
              target: { type: "name", id: name },
              outcome: "allowed",
              summary: by === undefined ? `Released ${name}` : `Removed ${name}`
            })
            yield* events.append(tx, { _tag: "NameReleased", name }, { userId, account: address })
            return name
          })
        ).pipe(Effect.catchTag("SqlError", Effect.die))
        yield* events.wake
        yield* forget(userId)
        if (by === undefined) {
          yield* analytics.capture(userId, { _tag: "name_released" }, { id: released, at: yield* DateTime.now })
        }
      })

      return Names.of({ check, suggest, mine, claim, release })
    })
  )
}
