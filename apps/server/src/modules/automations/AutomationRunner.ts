import { actionOf, asksFirst, conditionOf, isProtective, triggerOf } from "@bluechip/domain/automations/Automation"
import type { Facts } from "@bluechip/domain/automations/Condition"
import type { JudgmentConfig } from "@bluechip/domain/automations/conditions/Judgment"
import { planLegs } from "@bluechip/domain/automations/Planner"
import { type ConditionRecord, type RunOutcome, RunSkip, type TriggerData } from "@bluechip/domain/automations/Run"
import { gate, type SkipReason } from "@bluechip/domain/automations/Settings"
import type { AgentId, UserId } from "@bluechip/domain/Ids"
import { waves } from "@bluechip/domain/intents/Batch"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Price, Shares } from "@bluechip/domain/market/Units"
import { limitSentence } from "@bluechip/domain/plans/Limits"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { complete } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type { Address } from "viem"
import { type SlotKind, Slots } from "../../platform/slots/Slots.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { AutomationsRuns, AutomationsSkipped, BatchesCreated, count } from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { Intents } from "../intents/Intents.ts"
import { marketStatus } from "../market/Calendar.ts"
import { MarketPrices } from "../market/MarketPrices.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { valueHoldings } from "../portfolio/Valuation.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { AutomationRuns, type RunResult } from "./AutomationRuns.ts"
import { type AutomationRow, Automations } from "./Automations.ts"
import { Judgments } from "./Judgments.ts"
import { NewsItems } from "./NewsItems.ts"

/** At most two of a user's runs at once, across every runner: a third waits for one to end. */
export const RUN_SLOTS: SlotKind = { name: "runs", max: 2, lasts: "5 minutes" }

/**
 * One run of an automation at a time, across every runner: its settings are checked against what the run before it
 * counted (its fires, when it last fired), never against a copy read before that run ended.
 */
export const AUTOMATION_SLOT: SlotKind = { name: "automation", max: 1, lasts: "5 minutes" }

// A plan's size as the batch metrics group it: 1, 2–3, 4–6, 7+.
const sizeBucket = (size: number) => size <= 1 ? "1" : size <= 3 ? "2-3" : size <= 6 ? "4-6" : "7+"

const SKIPPED: Readonly<Record<SkipReason, string>> = {
  inactive: "It isn't active.",
  cooldown: "It fired less than its cooldown ago.",
  quietHours: "It is in its quiet hours.",
  marketClosed: "The market is closed.",
  done: "It already fired as often as it may.",
  expired: "It has expired."
}

// Skipped for the plan's least interval, not its own cooldown.
const planIntervalText = (minutes: number) =>
  `Your plan runs an automation at most ${
    minutes % 60 === 0 ? (minutes === 60 ? "hourly" : `every ${minutes / 60} hours`) : `every ${minutes} minutes`
  }.`

// The outcomes that count as a fire: it told you, asked you or proposed trades.
const FIRED: ReadonlyArray<RunOutcome> = ["notified", "asked", "proposed"]

// A market price older than this, while regular trading is on, is stale.
const FRESH = Duration.minutes(20)

const trades = (count: number) => `${count} ${count === 1 ? "trade" : "trades"}`

/**
 * One fire of an automation, for a window: settings and the agent first (on the automation as it is now, one run of
 * it at a time, before the run counts against the day's), then the conditions in order (judgments asked and logged),
 * then the action's legs, proposed as intents through the account's desk (each once, keyed by the window and its
 * place), and the run recorded with why it ended as it did. Running it again for the same window (after a restart)
 * finishes the run already started, counts its fire if that was cut short, and proposes nothing twice.
 */
export class AutomationRunner extends Context.Service<AutomationRunner, {
  readonly fire: (automationId: string, windowKey: string, trigger: TriggerData) => Effect.Effect<void>
}>()("@bluechip/server/AutomationRunner") {
  static readonly layer = Layer.effect(
    AutomationRunner,
    Effect.gen(function*() {
      const automations = yield* Automations
      const runs = yield* AutomationRuns
      const entitlements = yield* Entitlements
      const slots = yield* Slots
      const analytics = yield* Analytics
      const agentStore = yield* AgentStore
      const switches = yield* Switches
      const accounts = yield* Accounts
      const balances = yield* AccountBalances
      const market = yield* MarketPrices
      const intents = yield* Intents
      const judgments = yield* Judgments
      const news = yield* NewsItems
      // How late after its window a fire starts at most (`FireAutomation`'s jitter).
      const jitterSeconds = yield* Config.Int("AUTOMATION_JITTER_SECONDS").pipe(Config.withDefault(120), Effect.orDie)

      // The conditions in order, stopping at the first that fails.
      const evaluate = Effect.fnUntraced(function*(
        row: AutomationRow,
        owner: Owner,
        runId: string,
        facts: Facts,
        trigger: TriggerData
      ) {
        const records: Array<ConditionRecord> = []
        for (const entry of row.conditions) {
          if (entry.type === "judgment") {
            const story = trigger.newsItemId === null ? undefined : yield* news.get(trigger.newsItemId)
            const result = yield* judgments.judge(owner, runId, entry.config as JudgmentConfig, story)
            records.push({ type: entry.type, ...result })
          } else {
            const result = conditionOf(entry).evaluate!(entry.config, facts)
            records.push({ type: entry.type, ...result, judgmentId: null })
          }
          if (!records.at(-1)!.pass) break
        }
        return records
      })

      // The conditions and the action, once the run may go on and is counted.
      const run = Effect.fnUntraced(function*(
        row: AutomationRow,
        runId: string,
        trigger: TriggerData,
        spec: AgentSpec | null
      ) {
        const now = yield* DateTime.now
        const marketOpen = marketStatus(now).session === "regular"
        const owner: Owner = {
          id: row.userId as UserId,
          account: (yield* accounts.me(row.userId as UserId)).account.address
        }
        const holdings = yield* balances.of(owner.account as Address)
        const prices = yield* market.prices
        const facts: Facts = {
          now,
          marketOpen,
          pricesFresh: prices.size > 0 &&
            (!marketOpen ||
              [...prices.values()].every((price) =>
                Duration.isLessThanOrEqualTo(DateTime.distance(price.tradedAt, now), FRESH)
              )),
          prices: new Map([...prices].map(([symbol, price]) => [symbol, price.price as Price])),
          holdings: new Map(
            [...holdings].filter(([symbol]) => symbol !== "USDC").map(([symbol, shares]) => [
              symbol as StockSymbol,
              shares as Shares
            ])
          )
        }

        const conditions = yield* evaluate(row, owner, runId, facts, trigger)
        const failed = conditions.find((record) => !record.pass)
        if (failed !== undefined) {
          return { outcome: "skipped" as RunOutcome, reason: failed.reason, conditions, intentIds: [] }
        }

        if (actionOf(row.action).plan === null) {
          const message = row.action.type === "notify" ? row.action.config.message.trim() : ""
          return {
            outcome: "notified" as RunOutcome,
            reason: message === "" ? `${trigger.summary}.` : message,
            conditions,
            intentIds: []
          }
        }

        // Your own trades always ask you (your Face ID signs them); an agent's ask when the automation does.
        const asking = row.agentId === null || asksFirst(row)
        const legs = planLegs(row.action, {
          portfolio: valueHoldings(holdings, prices, now),
          prices: facts.prices,
          spec
        }, asking)
        if (legs.length === 0) {
          return { outcome: "skipped" as RunOutcome, reason: "There was nothing to trade.", conditions, intentIds: [] }
        }

        // Several legs are one plan (the run's), sent wave by wave: each wave in one operation, or one approval, its
        // buys within the most the agent spends at once.
        const maxBuyCash = spec === null || asking ? undefined : configOf(spec.policies, tradeSize)?.maxPerTrade
        const operations = waves(legs, { maxBuyCash })
        if (legs.length > 1) {
          yield* count(BatchesCreated, { legs: sizeBucket(legs.length), waves: sizeBucket(operations.length) })
        }
        const proposed: Array<Intent> = []
        for (const [wave, operation] of operations.entries()) {
          for (const leg of operation) {
            const index = proposed.length
            proposed.push(
              yield* intents.propose(owner, {
                requestId: `${runId}:${index}`,
                dedupeKey: `automation:${runId}:${index}`,
                agentId: row.agentId as never,
                leg,
                reason: `${row.name}: ${trigger.summary}`,
                source: "automation",
                sourceId: runId,
                ask: asking,
                batch: legs.length > 1 ? { id: runId, wave } : undefined,
                protective: isProtective(row.action)
              })
            )
          }
        }
        return {
          outcome: (asking ? "asked" : "proposed") as RunOutcome,
          reason: asking ? `Asked you about ${trades(legs.length)}.` : `Proposed ${trades(legs.length)}.`,
          conditions,
          intentIds: proposed.map((intent) => intent.id as string)
        }
      })

      // Counts a run's fire (once: a run counted before isn't again), and ends the automation at its last.
      const countFire = Effect.fnUntraced(function*(row: AutomationRow, firedAt: DateTime.Utc) {
        const fires = yield* automations.fired(row.id, firedAt)
        const { maxFires } = row.settings
        if (fires !== undefined && maxFires !== null && fires >= maxFires) yield* automations.end(row.id, "done")
      })

      const fire = Effect.fn("AutomationRunner.fire")(function*(
        automationId: string,
        windowKey: string,
        trigger: TriggerData
      ) {
        yield* Effect.annotateCurrentSpan("automation.id", automationId)
        const found = yield* automations.get(automationId)
        if (found === undefined) return
        yield* Effect.annotateCurrentSpan({
          "user.id": found.userId,
          ...(found.agentId === null ? {} : { "agent.id": found.agentId })
        })

        const started = yield* runs.start({ automationId, userId: found.userId, windowKey, trigger })
        if (started.row.outcome !== "running") {
          // A restart between the run's end and its count: the run is the fact, so it is counted now.
          if (FIRED.includes(started.row.outcome)) yield* countFire(found, started.row.firedAt)
          return
        }

        // The run is the fact: a fire replayed after a restart finds it started and tells nothing again.
        const userId = found.userId as UserId
        const fact = { id: started.row.id, at: started.row.firedAt }
        const measureSkip = Effect.fnUntraced(function*(reason: string) {
          yield* count(AutomationsRuns, { trigger: found.trigger.type, action: found.action.type, outcome: "skipped" })
          yield* count(AutomationsSkipped, { reason })
          yield* analytics.capture(userId, { _tag: "automation_skipped", trigger: found.trigger.type, reason }, fact)
        })
        const skip = Effect.fnUntraced(
          function*(result: Omit<RunResult, "outcome" | "conditions" | "intentIds">, reason: string) {
            yield* runs.finish(started.row.id, { outcome: "skipped", conditions: [], intentIds: [], ...result })
            yield* measureSkip(reason)
          }
        )

        yield* slots.within(
          AUTOMATION_SLOT,
          automationId,
          Effect.gen(function*() {
            // The automation as the run before this one left it.
            const row = (yield* automations.get(automationId)) ?? found

            // Skipped before it counts against the day's runs: bluechip has automations switched off, or the agent it
            // runs for is paused.
            const switchedOff = yield* switches.require("automations").pipe(Effect.flip, Effect.option)
            if (switchedOff._tag === "Some") {
              return yield* skip({
                skip: RunSkip.cases.Switched.make({ name: "automations", reason: switchedOff.value.reason }),
                reason: "bluechip paused automations for now, so nothing was traded."
              }, "switched")
            }
            const tradingState = row.agentId === null ? undefined : yield* agentStore.tradingState(row.agentId)
            const agent = tradingState?.agent
            if (agent?.paused === true) {
              return yield* skip({
                skip: RunSkip.cases.AgentPaused.make({ agentId: agent.id as AgentId }),
                reason: `${agent.name} is paused, so nothing was traded.`
              }, "agent_paused")
            }

            // Its settings say no, or its plan's least interval (one made on a larger plan that has since ended runs no
            // faster than the plan in force allows; one that only sells is never slowed): not counted either.
            const now = yield* DateTime.now
            const facts = {
              active: row.status === "active",
              fires: row.fires,
              lastFiredAt: row.lastFiredAt,
              now,
              marketOpen: marketStatus(now).session === "regular",
              marketHours: triggerOf(row.trigger).marketHours,
              jitterSeconds
            }
            const leastCooldownMinutes = isProtective(row.action) ?
              0 :
              Math.ceil((yield* entitlements.limitOf(userId, "automations.minInterval")) / 60)
            const skipped = gate(row.settings, { ...facts, leastCooldownMinutes })
            if (skipped === "done" || skipped === "expired") yield* automations.end(row.id, skipped)
            if (skipped === "cooldown" && gate(row.settings, facts) === null) {
              return yield* skip({ reason: planIntervalText(leastCooldownMinutes) }, skipped)
            }
            if (skipped !== null) return yield* skip({ reason: SKIPPED[skipped] }, skipped)
            if (tradingState !== undefined && !tradingState.canTrade) {
              return yield* skip({ reason: "Its agent is paused or can't trade." }, "agent_cant_trade")
            }

            // Past the day's runs, the run is recorded as skipped and nothing is traded; one that only sells (a
            // stop-loss, a floor) protects what's held, so it never counts against them.
            const limited = isProtective(row.action) ?
              Option.none() :
              yield* entitlements.consume(userId, "automations.runs", 1, { fact: started.row.id })
                .pipe(Effect.flip, Effect.option)
            if (limited._tag === "Some") {
              const { key, limit, resetsAt, used } = limited.value
              return yield* skip({
                reason: limitSentence(limited.value, null),
                skip: RunSkip.cases.Limited.make({ key, limit, used, resetsAt })
              }, "limited")
            }

            // A failed run's reason is read after the fact, maybe once the automation has ended: it says what went
            // wrong, never that it will try again.
            const failed = (reason: string) => (cause: unknown) =>
              Effect.logWarning(`Automation ${automationId} failed to run`, cause).pipe(
                Effect.as({ outcome: "failed" as RunOutcome, reason, conditions: [], intentIds: [] })
              )
            // At most two of a user's runs at once: a third waits for one to end.
            const spec = tradingState?.session === undefined ? null : complete(tradingState.session.spec)
            const result = yield* slots.within(RUN_SLOTS, row.userId, run(row, started.row.id, trigger, spec))
              .pipe(
                Effect.catchTag(
                  "ChainError",
                  failed("It couldn't read your balances just then, so nothing was traded.")
                ),
                Effect.catchCause(failed("Something went wrong on bluechip's side, so nothing was traded."))
              )
            yield* runs.finish(started.row.id, result)
            if (result.outcome === "skipped") {
              yield* measureSkip(result.conditions.find((condition) => !condition.pass)?.type ?? "nothing_to_trade")
            } else {
              yield* count(AutomationsRuns, {
                trigger: row.trigger.type,
                action: row.action.type,
                outcome: result.outcome
              })
              yield* analytics.capture(userId, {
                _tag: "automation_fired",
                trigger: row.trigger.type,
                action: row.action.type,
                // At its fire the trades are only proposed: what they came to is told by each trade's own events.
                outcome: result.outcome,
                legs: result.intentIds.length
              }, fact)
            }
            if (FIRED.includes(result.outcome)) yield* countFire(row, started.row.firedAt)
          })
        )
      })

      return AutomationRunner.of({ fire })
    })
  )
}
