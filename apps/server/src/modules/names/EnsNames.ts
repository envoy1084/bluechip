// Names for sending and for showing: what a typed name resolves to on Base (`chooseRecipient` decides among the
// addresses it lists), and the primary names of addresses, for activity and notifications. Answers are cached in
// Valkey: a resolution for a minute, a primary name for an hour (ten minutes when there's none). Nothing is stored.
import { normalizeName } from "@bluechip/chain/ens/Handle"
import { NotFound, type Unavailable } from "@bluechip/domain/Errors"
import type { Address } from "@bluechip/domain/Ids"
import { chooseRecipient, fullNameOf, Recipient } from "@bluechip/domain/names/Recipient"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { EnsLookup } from "./EnsLookup.ts"

const RESOLVED_SECONDS = 60
const NAMED_SECONDS = 60 * 60
const UNNAMED_SECONDS = 10 * 60
/** The most addresses one `namesOf` looks up. */
export const MAX_NAMES = 50

/** ENS names for sending to and for showing who's who. */
export class EnsNames extends Context.Service<EnsNames, {
  /** Where money to `typed` (a name, or a bare handle under bchip.eth) goes on Base; `NotFound` when it lists none. */
  readonly resolve: (typed: string) => Effect.Effect<Recipient, NotFound | Unavailable>
  /** Each address's primary name on Base, `null` without one; at most `MAX_NAMES`, and none when ENS can't answer. */
  readonly namesOf: (addresses: ReadonlyArray<Address>) => Effect.Effect<Record<string, string | null>>
}>()("@bluechip/server/EnsNames") {
  static readonly layer = Layer.effect(
    EnsNames,
    Effect.gen(function*() {
      const lookup = yield* EnsLookup
      const redis = yield* Redis.Redis
      const recipientCodec = Schema.fromJsonString(Recipient)
      const nameCodec = Schema.fromJsonString(Schema.NullOr(Schema.String))

      const cached = <A>(key: string, codec: Schema.Codec<A, string>) =>
        redis.send<string | null>("GET", key).pipe(
          Effect.flatMap((value) =>
            value === null ? Effect.succeedNone : Schema.decodeUnknownEffect(codec)(value).pipe(Effect.map(Option.some))
          ),
          Effect.orElseSucceed(() => Option.none<A>())
        )
      const keep = <A>(key: string, codec: Schema.Codec<A, string>, value: A, seconds: number) =>
        Schema.encodeEffect(codec)(value).pipe(
          Effect.flatMap((encoded) => redis.send("SET", key, encoded, "EX", String(seconds))),
          Effect.ignore
        )

      const resolve = Effect.fn("EnsNames.resolve")(function*(typed: string) {
        const name = normalizeName(typed)
        if (name === null) return yield* new NotFound({ resource: "name", id: typed })
        const full = fullNameOf(name)

        const key = `${VALKEY_PREFIX}ens:resolve:${full}`
        const hit = yield* cached(key, recipientCodec)
        if (Option.isSome(hit)) return hit.value

        const recipient = chooseRecipient(full, yield* lookup.addresses(full))
        if (recipient === null) return yield* new NotFound({ resource: "name", id: full })
        yield* keep(key, recipientCodec, recipient, RESOLVED_SECONDS)
        return recipient
      })

      const nameOf = Effect.fnUntraced(
        function*(address: Address) {
          const key = `${VALKEY_PREFIX}ens:name:${address.toLowerCase()}`
          const hit = yield* cached(key, nameCodec)
          if (Option.isSome(hit)) return hit.value

          const name = yield* lookup.nameOf(address)
          yield* keep(key, nameCodec, name, name === null ? UNNAMED_SECONDS : NAMED_SECONDS)
          return name
        },
        Effect.orElseSucceed(() => null)
      )

      const namesOf = Effect.fn("EnsNames.namesOf")(function*(addresses: ReadonlyArray<Address>) {
        const unique = [...new Set(addresses.map((address) => address.toLowerCase() as Address))].slice(0, MAX_NAMES)
        const names = yield* Effect.forEach(unique, nameOf, { concurrency: 10 })
        return Object.fromEntries(unique.map((address, index) => [address, names[index] ?? null]))
      })

      return EnsNames.of({ resolve, namesOf })
    })
  )
}
