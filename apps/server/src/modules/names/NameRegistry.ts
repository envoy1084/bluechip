// Names under bchip.eth live in Namespace's offchain registry, its only store: bluechip keeps nothing about them in
// Postgres. This port reads and writes them through Namespace's REST API (`POST /api/v1/subnames` creates or replaces
// a name whole, `GET`/`DELETE /api/v1/subnames/{name}`, `POST /api/v1/subnames/search`), production's for mainnet and
// staging's for Sepolia. Every name is created under `bchip.eth` itself: an agent's `momentum.alice` is a label with a
// dot, since a key for `bchip.eth` may not write under `alice.bchip.eth`. Namespace takes Base's address as coin
// `8453` (and answers ENSIP-11's coin type for it through its gateway), and doesn't take Base Sepolia's yet, so
// Sepolia's names carry only Ethereum's. Without a key, development and tests keep names in Valkey.
import { Unavailable } from "@bluechip/domain/Errors"
import type { Address } from "@bluechip/domain/Ids"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import * as Config from "effect/Config"
import type { ConfigError } from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

/** Which ENS the names are read on: production's on Ethereum, paper's on Sepolia. */
export const EnsNetwork = Schema.Literals(["mainnet", "sepolia"])

export type EnsNetwork = typeof EnsNetwork.Type

const API: Record<EnsNetwork, string> = {
  mainnet: "https://offchain-manager.namespace.ninja",
  sepolia: "https://staging.offchain-manager.namespace.ninja"
}

/** The coins a network's names carry the account's address on, as Namespace numbers them. */
export const COINS: Record<EnsNetwork, ReadonlyArray<number>> = {
  mainnet: [60, 8453],
  sepolia: [60]
}

/** A name as Namespace holds it: its label under `bchip.eth`, addresses by coin, text records and owner. */
export class NameRecord extends Schema.Class<NameRecord>("@bluechip/server/NameRegistry/NameRecord")({
  label: Schema.String,
  addresses: Schema.Record(Schema.String, Schema.String),
  texts: Schema.Record(Schema.String, Schema.String),
  /** Namespace's own records, never in ENS: what finds an agent's name from the agent. */
  metadata: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  owner: Schema.optional(Schema.NullOr(Schema.String))
}) {}

const Page = Schema.Struct({ items: Schema.Array(NameRecord), totalItems: Schema.Int })

const unavailable = new Unavailable({ dependency: "names", retryAfterSeconds: null })

/** The names under bchip.eth. Every failure to reach Namespace is `Unavailable`. */
export class NameRegistry extends Context.Service<NameRegistry, {
  readonly network: EnsNetwork
  /** The name with this label. */
  readonly get: (label: string) => Effect.Effect<Option.Option<NameRecord>, Unavailable>
  /** Writes the name whole: its addresses, texts and owner replace what it had. */
  readonly put: (record: NameRecord) => Effect.Effect<void, Unavailable>
  /** Deletes the name, records and all; one that isn't there is already gone. */
  readonly remove: (label: string) => Effect.Effect<void, Unavailable>
  /** The names `owner` holds. */
  readonly ownedBy: (owner: Address) => Effect.Effect<ReadonlyArray<NameRecord>, Unavailable>
}>()("@bluechip/server/NameRegistry") {
  /** Namespace's API on `network` with `apiKey`. */
  static readonly layerHttp = (network: EnsNetwork, apiKey: Redacted.Redacted) =>
    Layer.effect(
      NameRegistry,
      Effect.gen(function*() {
        const http = (yield* HttpClient.HttpClient).pipe(
          HttpClient.mapRequest(HttpClientRequest.prependUrl(API[network])),
          HttpClient.mapRequest(HttpClientRequest.setHeader("x-auth-token", Redacted.value(apiKey)))
        )
        const fullName = (label: string) => `${label}.${NAME_PARENT}`
        const failed = (operation: string) => (cause: unknown) =>
          Effect.logWarning(`Namespace couldn't ${operation}`, cause).pipe(Effect.andThen(Effect.fail(unavailable)))

        const get = (label: string) =>
          http.get(`/api/v1/subnames/${encodeURIComponent(fullName(label))}`).pipe(
            Effect.flatMap((response) =>
              response.status === 404
                ? Effect.succeedNone
                : HttpClientResponse.filterStatusOk(response).pipe(
                  Effect.flatMap(HttpClientResponse.schemaBodyJson(NameRecord)),
                  Effect.map(Option.some)
                )
            ),
            Effect.catch(failed("read a name"))
          )

        const put = (record: NameRecord) =>
          HttpClientRequest.post("/api/v1/subnames").pipe(
            HttpClientRequest.bodyJsonUnsafe({
              parentName: NAME_PARENT,
              label: record.label,
              addresses: Object.entries(record.addresses).map(([coin, value]) => ({ coin: Number(coin), value })),
              texts: Object.entries(record.texts).map(([key, value]) => ({ key, value })),
              metadata: Object.entries(record.metadata ?? {}).map(([key, value]) => ({ key, value })),
              owner: record.owner ?? undefined
            }),
            http.execute,
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.asVoid,
            Effect.catch(failed("write a name"))
          )

        const remove = (label: string) =>
          http.del(`/api/v1/subnames/${encodeURIComponent(fullName(label))}`).pipe(
            Effect.flatMap((response) =>
              response.status === 404 ? Effect.void : HttpClientResponse.filterStatusOk(response).pipe(Effect.asVoid)
            ),
            Effect.catch(failed("delete a name"))
          )

        const ownedBy = (owner: Address) =>
          HttpClientRequest.post("/api/v1/subnames/search").pipe(
            HttpClientRequest.bodyJsonUnsafe({ parentName: NAME_PARENT, owner, page: 1, size: 100 }),
            http.execute,
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(Page)),
            Effect.map((page) => page.items),
            Effect.catch(failed("search names"))
          )

        return NameRegistry.of({ network, get, put, remove, ownedBy })
      })
    )

  /**
   * Names in Valkey, for development and tests: every process of a deployment (and every test server, which share
   * their database and so their event consumers) sees the same names, as they would Namespace's.
   */
  static readonly layerLocal = (network: EnsNetwork = "sepolia") =>
    Layer.effect(
      NameRegistry,
      Effect.gen(function*() {
        const redis = yield* Redis.Redis
        const codec = Schema.fromJsonString(NameRecord)
        const recordKey = (label: string) => `${VALKEY_PREFIX}names:record:${label}`
        const ownerKey = (owner: string) => `${VALKEY_PREFIX}names:owner:${owner.toLowerCase()}`

        const get = (label: string) =>
          redis.send<string | null>("GET", recordKey(label)).pipe(
            Effect.flatMap((value) =>
              value === null ?
                Effect.succeedNone :
                Schema.decodeUnknownEffect(codec)(value).pipe(Effect.map(Option.some))
            ),
            Effect.orDie
          )

        const remove = Effect.fnUntraced(function*(label: string) {
          const found = yield* get(label)
          if (Option.isNone(found)) return
          yield* redis.send("DEL", recordKey(label))
          if (found.value.owner) yield* redis.send("SREM", ownerKey(found.value.owner), label)
        }, Effect.orDie)

        const put = Effect.fnUntraced(function*(record: NameRecord) {
          const before = yield* get(record.label)
          if (Option.isSome(before) && before.value.owner) {
            yield* redis.send("SREM", ownerKey(before.value.owner), record.label)
          }
          yield* redis.send("SET", recordKey(record.label), yield* Schema.encodeEffect(codec)(record))
          if (record.owner) yield* redis.send("SADD", ownerKey(record.owner), record.label)
        }, Effect.orDie)

        const ownedBy = (owner: Address) =>
          redis.send<ReadonlyArray<string>>("SMEMBERS", ownerKey(owner)).pipe(
            Effect.orDie,
            Effect.flatMap((labels) => Effect.forEach(labels, get)),
            Effect.map((found) => found.flatMap((record) => Option.isSome(record) ? [record.value] : []))
          )

        return NameRegistry.of({ network, get, put, remove, ownedBy })
      })
    )

  /**
   * Namespace's API with `NAMESPACE_API_KEY` on `ENS_NETWORK`; without a key, names in Valkey, except on paper and
   * production, which refuse to start without one.
   */
  static readonly layer: Layer.Layer<NameRegistry, ConfigError, HttpClient.HttpClient | Redis.Redis> = Layer.unwrap(
    Effect.gen(function*() {
      const network = yield* Config.Literals(["mainnet", "sepolia"], "ENS_NETWORK").pipe(
        Config.withDefault("sepolia" as const)
      )
      const apiKey = yield* Config.option(Config.Redacted("NAMESPACE_API_KEY"))
      if (Option.isSome(apiKey)) {
        return NameRegistry.layerHttp(network, apiKey.value) as Layer.Layer<
          NameRegistry,
          never,
          HttpClient.HttpClient | Redis.Redis
        >
      }

      const environment = yield* Config.Literals(["development", "paper", "production"], "DEPLOYMENT_ENVIRONMENT").pipe(
        Config.withDefault("development" as const)
      )
      if (environment !== "development") {
        return yield* Effect.die(new Error("NAMESPACE_API_KEY is required on paper and production"))
      }
      return NameRegistry.layerLocal(network) as Layer.Layer<NameRegistry, never, HttpClient.HttpClient | Redis.Redis>
    })
  )
}
