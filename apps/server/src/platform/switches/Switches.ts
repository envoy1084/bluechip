// The global switches (`packages/domain/src/plans/Switches.ts`): an admin stops trading (everywhere or for some
// stocks), sponsored gas, automations, the assistant or the Telegram bot, with a reason. Work checks its switch before
// it starts (`require`), so a switched-off feature refuses with `Paused` and never half-runs, and everything else keeps
// running. Kept in Postgres, read through Valkey for a few seconds, so every process sees a change within seconds.
import { Paused } from "@bluechip/domain/Errors"
import type { AdminId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { stops, Switch, type SwitchName } from "@bluechip/domain/plans/Switches"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { Database } from "../db/Database.ts"
import { VALKEY_PREFIX } from "../valkey/Valkey.ts"
import { switches } from "./tables.ts"

const CACHE_KEY = `${VALKEY_PREFIX}switches`
const CACHE_SECONDS = 5

const NAMES: ReadonlyArray<SwitchName> = ["trading", "sponsorship", "automations", "assistant", "telegram"]

/** The global switches. */
export class Switches extends Context.Service<Switches, {
  /** Every switch as it stands. */
  readonly all: Effect.Effect<ReadonlyArray<Switch>>
  /**
   * Fails with `Paused` when `name` is off for the work: for `trading`, work on `stocks` (any trade, when none are
   * given).
   */
  readonly require: (name: SwitchName, stocks?: ReadonlyArray<StockSymbol>) => Effect.Effect<void, Paused>
  /** Turns `name` on, or off with a reason (for `trading`, maybe for some stocks only). */
  readonly set: (
    name: SwitchName,
    change: { readonly on: boolean; readonly stocks?: ReadonlyArray<StockSymbol>; readonly reason: string | null },
    by: AdminId
  ) => Effect.Effect<Switch>
}>()("@bluechip/server/Switches") {
  static readonly layer = Layer.effect(
    Switches,
    Effect.gen(function*() {
      const db = yield* Database
      const redis = yield* Redis.Redis
      const codec = Schema.fromJsonString(Schema.toCodecJson(Schema.Array(Switch)))

      const read = Effect.gen(function*() {
        const rows = yield* db.select().from(switches).pipe(Effect.orDie)
        return NAMES.map((name) => {
          const row = rows.find((candidate) => candidate.name === name)
          return row === undefined
            ? new Switch({ name, on: true, stocks: [], reason: null, changedBy: null, changedAt: null })
            : new Switch({
              name,
              on: row.on,
              stocks: row.stocks,
              reason: row.reason,
              changedBy: row.changedBy as AdminId | null,
              changedAt: row.changedAt
            })
        })
      })

      // Valkey first; a missing or unreadable cache, or Valkey down, reads Postgres (switches must hold when the
      // cache doesn't).
      const all = Effect.gen(function*() {
        const cached = yield* redis.send<string | null>("GET", CACHE_KEY).pipe(Effect.orElseSucceed(() => null))
        if (cached !== null) {
          const decoded = yield* Schema.decodeUnknownEffect(codec)(cached).pipe(Effect.option)
          if (decoded._tag === "Some") return decoded.value
        }
        const current = yield* read
        const encoded = yield* Schema.encodeEffect(codec)(current).pipe(Effect.orDie)
        yield* redis.send("SET", CACHE_KEY, encoded, "EX", String(CACHE_SECONDS)).pipe(Effect.ignore)
        return current
      }).pipe(Effect.withSpan("Switches.all"))

      const require = Effect.fn("Switches.require")(
        function*(name: SwitchName, stocks: ReadonlyArray<StockSymbol> = []) {
          const current = (yield* all).find((candidate) => candidate.name === name)!
          if (!stops(current, stocks)) return
          return yield* new Paused({
            switch: name,
            stocks: current.stocks,
            reason: current.reason ?? "Paused by bluechip."
          })
        }
      )

      const set = Effect.fn("Switches.set")(function*(
        name: SwitchName,
        change: { readonly on: boolean; readonly stocks?: ReadonlyArray<StockSymbol>; readonly reason: string | null },
        by: AdminId
      ) {
        const values = {
          name,
          on: change.on,
          stocks: change.on ? [] : [...change.stocks ?? []],
          reason: change.on ? null : change.reason,
          changedBy: by,
          changedAt: yield* DateTime.now
        }
        const row = { ...values, changedBy: values.changedBy as `admin_${string}` }
        yield* db.insert(switches).values(row).onConflictDoUpdate({ target: switches.name, set: row })
          .pipe(Effect.orDie)
        yield* redis.send("DEL", CACHE_KEY).pipe(Effect.ignore)
        return new Switch(values)
      })

      return Switches.of({ all, require, set })
    })
  )
}
