import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { triggerOf } from "@bluechip/domain/automations/Automation"
import { formatPrice } from "@bluechip/domain/automations/Format"
import type { TriggerData } from "@bluechip/domain/automations/Run"
import { waitsForMarket } from "@bluechip/domain/automations/Settings"
import type { PriceTick, Step, WatchState } from "@bluechip/domain/automations/Trigger"
import { stepPriceCross } from "@bluechip/domain/automations/triggers/PriceCross"
import { stepPriceMove } from "@bluechip/domain/automations/triggers/PriceMove"
import type { UserId } from "@bluechip/domain/Ids"
import type { MarketPrice } from "@bluechip/domain/market/Market"
import * as Singleton from "effect/cluster/Singleton"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { AutomationsDeferred, count } from "../../../platform/telemetry/Metrics.ts"
import { marketStatus } from "../../market/Calendar.ts"
import { MarketPrices } from "../../market/MarketPrices.ts"
import { type AutomationRow, Automations } from "../Automations.ts"
import { FireAutomation } from "../FireAutomation.ts"

const NEW_YORK = DateTime.zoneMakeNamedUnsafe("America/New_York")

const newYorkDay = (at: DateTime.Utc) => {
  const { day, month, year } = DateTime.toParts(DateTime.setZone(at, NEW_YORK))
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

// How many automations of one tick are moved on at once.
const CONCURRENCY = 16

/**
 * The watcher of `priceMove` and `priceCross` automations: one subscription to market prices serves them all. Each
 * change moves the automations on that stock (their extremes, the day's first price, the side of a level, kept in
 * their state) and starts a fire for each window crossed, once. A price traded outside the regular session leaves an
 * automation that waits for the market as it was, so a crossing then is seen again, and fires, at the open.
 */
export class PriceWatcher extends Context.Service<PriceWatcher, {
  /** Market prices that changed, for everyone's automations (or one user's). */
  readonly observe: (
    prices: ReadonlyArray<MarketPrice>,
    options?: { readonly userId?: UserId | undefined }
  ) => Effect.Effect<void>
}>()("@bluechip/server/PriceWatcher") {
  static readonly layer = Layer.effect(
    PriceWatcher,
    Effect.gen(function*() {
      const automations = yield* Automations
      const { stocks } = yield* ChainDeployment
      const engine = yield* WorkflowEngine.WorkflowEngine
      // The automations with a crossing left for the open, so each is counted once.
      const deferred = new Set<string>()

      const move = Effect.fnUntraced(function*(row: AutomationRow, price: MarketPrice) {
        const tick: PriceTick = {
          price: price.price,
          previousClose: price.previousClose,
          day: newYorkDay(price.tradedAt),
          at: DateTime.formatIso(price.tradedAt)
        }
        const rule = row.trigger
        const step = (state: WatchState): Step =>
          rule.type === "priceMove" ?
            stepPriceMove(rule.config, state, tick) :
            rule.type === "priceCross" ?
            stepPriceCross(rule.config, state, tick) :
            { state, fire: null }

        const marketOpen = marketStatus(price.tradedAt).session === "regular"
        if (waitsForMarket(row.settings, { marketHours: triggerOf(rule).marketHours, marketOpen })) {
          if (deferred.has(row.id) || step(yield* automations.state(row.id)).fire === null) return
          deferred.add(row.id)
          return yield* count(AutomationsDeferred, { trigger: rule.type })
        }
        deferred.delete(row.id)

        const fire = yield* automations.advance(row.id, step)
        if (fire === null) return

        const name = stocks.find((stock) => stock.symbol === price.symbol)?.name ?? price.symbol
        const trigger: TriggerData = {
          summary: `${name} is at ${formatPrice(price.price)}.`,
          symbol: price.symbol,
          price: price.price,
          newsItemId: null
        }
        yield* FireAutomation.execute({ automationId: row.id, windowKey: fire, trigger }, { discard: true })
          .pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))
      })

      const observe = Effect.fn("PriceWatcher.observe")(function*(
        prices: ReadonlyArray<MarketPrice>,
        options: { readonly userId?: UserId | undefined } = {}
      ) {
        if (prices.length === 0) return
        // Only the automations on the stocks that moved.
        const bySymbol = new Map(prices.map((price) => [price.symbol as string, price]))
        yield* Effect.forEach(
          yield* automations.watched("price", options.userId, [...bySymbol.keys()]),
          (row) => {
            const price = bySymbol.get((row.trigger.config as { readonly symbol: string }).symbol)
            return price === undefined ? Effect.void : move(row, price).pipe(
              Effect.catchCause((cause) => Effect.logWarning(`Automation ${row.id}: its price tick failed`, cause))
            )
          },
          { concurrency: CONCURRENCY, discard: true }
        )
      })

      return PriceWatcher.of({ observe })
    })
  )

  /**
   * Follows market prices on one runner of the cluster, again after a failure. Ticks that arrive while the watcher
   * is busy are merged, the latest price of each stock kept, so it never works through prices already stale.
   */
  static readonly watch = Singleton.make(
    "automations.prices",
    Effect.gen(function*() {
      const watcher = yield* PriceWatcher
      const market = yield* MarketPrices
      const latest = new Map<string, MarketPrice>()
      const waiting = yield* Queue.sliding<void>(1)

      const collect = market.changes.pipe(
        Stream.runForEach((prices) =>
          Effect.andThen(
            Effect.sync(() => prices.forEach((price) => latest.set(price.symbol, price))),
            Queue.offer(waiting, undefined)
          )
        ),
        Effect.retry(Schedule.spaced("5 seconds"))
      )
      const handle = Queue.take(waiting).pipe(
        Effect.andThen(Effect.sync(() => {
          const prices = [...latest.values()]
          latest.clear()
          return prices
        })),
        Effect.flatMap((prices) =>
          watcher.observe(prices, {}).pipe(
            Effect.catchCause((cause) => Effect.logWarning("Price watcher failed on a tick", cause))
          )
        ),
        Effect.forever
      )
      yield* Effect.all([collect, handle], { concurrency: 2, discard: true })
    }),
    { shardGroup: "singletons" }
  )
}
