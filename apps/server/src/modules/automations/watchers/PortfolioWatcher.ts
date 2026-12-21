import { triggerOf } from "@bluechip/domain/automations/Automation"
import type { TriggerData } from "@bluechip/domain/automations/Run"
import { waitsForMarket } from "@bluechip/domain/automations/Settings"
import type { Step, WatchState } from "@bluechip/domain/automations/Trigger"
import { stepDrift } from "@bluechip/domain/automations/triggers/Drift"
import { stepPortfolioLevel } from "@bluechip/domain/automations/triggers/PortfolioLevel"
import type { UserId } from "@bluechip/domain/Ids"
import { configOf } from "@bluechip/domain/policies/Policy"
import { rebalance } from "@bluechip/domain/policies/Rebalance"
import * as Arr from "effect/Array"
import * as Singleton from "effect/cluster/Singleton"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import type { Address } from "viem"
import { AutomationsDeferred, count } from "../../../platform/telemetry/Metrics.ts"
import { Accounts } from "../../accounts/Accounts.ts"
import { AgentStore } from "../../agents/AgentStore.ts"
import { marketStatus } from "../../market/Calendar.ts"
import { MarketPrices } from "../../market/MarketPrices.ts"
import { AccountBalances } from "../../portfolio/AccountBalances.ts"
import { valueHoldings } from "../../portfolio/Valuation.ts"
import { type AutomationRow, Automations } from "../Automations.ts"
import { FireAutomation } from "../FireAutomation.ts"

// How many accounts' balances are read at once.
const CONCURRENCY = 8

/**
 * The watcher of `drift` and `portfolio` automations: each account's portfolio valued at market prices, read once
 * for all of its automations (every five minutes, and when its money moves), moving each automation on (which side
 * of its threshold it is) and starting a fire when it crosses, once. Outside the regular session an automation that
 * waits for the market is left as it was, so a crossing then fires at the open.
 */
export class PortfolioWatcher extends Context.Service<PortfolioWatcher, {
  /** Reads the portfolios of everyone's automations (or one user's). */
  readonly check: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<void>
}>()("@bluechip/server/PortfolioWatcher") {
  static readonly layer = Layer.effect(
    PortfolioWatcher,
    Effect.gen(function*() {
      const automations = yield* Automations
      const accounts = yield* Accounts
      const balances = yield* AccountBalances
      const market = yield* MarketPrices
      const agentStore = yield* AgentStore
      const engine = yield* WorkflowEngine.WorkflowEngine
      // The automations with a crossing left for the open, so each is counted once.
      const deferred = new Set<string>()

      const check = Effect.fn("PortfolioWatcher.check")(
        function*(options: { readonly userId?: UserId | undefined } = {}) {
          const now = yield* DateTime.now
          const at = DateTime.formatIso(now)
          const marketOpen = marketStatus(now).session === "regular"
          const prices = yield* market.prices
          let fired = 0

          const move = Effect.fnUntraced(function*(row: AutomationRow, portfolio: ReturnType<typeof valueHoldings>) {
            const rule = row.trigger
            const target = rule.type === "drift" && row.agentId !== null
              ? yield* agentStore.tradingState(row.agentId).pipe(
                Effect.map(({ session }) =>
                  session === undefined ? undefined : configOf(session.spec.policies, rebalance)
                )
              )
              : undefined
            const step = (state: WatchState): Step =>
              rule.type === "portfolio" ?
                stepPortfolioLevel(rule.config, state, portfolio, at) :
                rule.type === "drift" && target !== undefined ?
                stepDrift(target, state, portfolio, at) :
                { state, fire: null }

            if (waitsForMarket(row.settings, { marketHours: triggerOf(rule).marketHours, marketOpen })) {
              if (deferred.has(row.id) || step(yield* automations.state(row.id)).fire === null) return
              deferred.add(row.id)
              return yield* count(AutomationsDeferred, { trigger: rule.type })
            }
            deferred.delete(row.id)

            const fire = yield* automations.advance(row.id, step)
            if (fire === null) return
            fired++

            const trigger: TriggerData = {
              summary: rule.type === "drift"
                ? "Your mix drifted from its target."
                : "Your portfolio crossed its level.",
              symbol: null,
              price: null,
              newsItemId: null
            }
            yield* FireAutomation.execute({ automationId: row.id, windowKey: fire, trigger }, { discard: true })
              .pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))
          })

          // One read of each account's balances serves all of its automations.
          const byUser = Arr.groupBy(yield* automations.watched("portfolio", options.userId), (row) => row.userId)
          yield* Effect.forEach(
            Object.entries(byUser),
            ([userId, rows]) =>
              Effect.gen(function*() {
                const address = (yield* accounts.me(userId as UserId)).account.address as Address
                const portfolio = valueHoldings(yield* balances.of(address), prices, now)
                // A stock held without a price would count as nothing, and its weight as moved to cash: next sweep.
                if (portfolio.holdings.some((holding) => holding.price === null)) return
                for (const row of rows) {
                  yield* move(row, portfolio).pipe(
                    Effect.catchCause((cause) => Effect.logWarning(`Automation ${row.id} couldn't be checked`, cause))
                  )
                }
              }).pipe(
                Effect.catchCause((cause) =>
                  Effect.logWarning(`User ${userId}: their portfolio couldn't be read`, cause)
                )
              ),
            { concurrency: CONCURRENCY, discard: true }
          )
          // A sweep that fired nothing leaves no trace (`BluechipTracer` drops it).
          if (fired === 0) yield* Effect.annotateCurrentSpan("bluechip.idle", true)
        }
      )

      return PortfolioWatcher.of({ check })
    })
  )

  /** Every five minutes, on one runner of the cluster; accounts whose money moved are checked sooner (`PortfolioTriggers`). */
  static readonly watch = Singleton.make(
    "automations.portfolios",
    Effect.gen(function*() {
      const watcher = yield* PortfolioWatcher
      yield* watcher.check().pipe(
        Effect.catchCause((cause) => Effect.logWarning("Portfolio watcher failed", cause)),
        Effect.repeat(Schedule.spaced("5 minutes"))
      )
    }),
    { shardGroup: "singletons" }
  )
}
