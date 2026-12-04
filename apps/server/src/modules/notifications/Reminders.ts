import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { AgentId, UserId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import {
  digestOf,
  notificationOfExpiring,
  notificationOfPlanEnded,
  notificationOfPlanEnding,
  notificationOfSessionEnding,
  notificationOfWaiting
} from "@bluechip/domain/notifications/Drafts"
import { digestDue } from "@bluechip/domain/notifications/QuietHours"
import { and, between, eq, gt, gte, inArray, isNotNull, lt, notExists, or } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { users } from "../accounts/tables.ts"
import { agents, agentSessions } from "../agents/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { billingPayments } from "../billing/tables.ts"
import { toIntent } from "../intents/IntentStore.ts"
import { intents } from "../intents/tables.ts"
import { Notifications } from "./Notifications.ts"
import { notifications as notificationsTable } from "./tables.ts"

// An agent's trade waiting this long is worth telling; an approval this close to its end is worth a reminder.
const WAITING_HOURS = 1
const EXPIRING_HOURS = 1

/**
 * The notifications time makes: an agent's trade still waiting after an hour, an approval expiring within the hour,
 * an agent's session ending in 7 days and in 1 day (each once: their keys dedupe), and each user's daily digest of
 * the kinds they hold back for it.
 */
export class Reminders extends Context.Service<Reminders, {
  /** Everyone's reminders (the cron), or one user's. */
  readonly remind: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<void>
  /**
   * The digest of the last 24 hours for each user (everyone, or one user) for whom it is now 08:00 in their time zone:
   * what the kinds they hold back held. The cron runs it hourly; each user's local date keys it, so once a day.
   */
  readonly digest: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<void>
}>()("@bluechip/server/Reminders") {
  static readonly layer = Layer.effect(
    Reminders,
    Effect.gen(function*() {
      const db = yield* Database
      const notifications = yield* Notifications
      const analytics = yield* Analytics
      const { stocks } = yield* ChainDeployment
      const stockName = (symbol: StockSymbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol

      const agentName = Effect.fnUntraced(function*(agentId: string | null) {
        if (agentId === null) return null
        const [row] = yield* db.select({ name: agents.name }).from(agents)
          .where(eq(agents.id, agentId as `agent_${string}`)).pipe(Effect.orDie)
        return row?.name ?? null
      })

      const remind = Effect.fn("Reminders.remind")(function*(options: { readonly userId?: UserId | undefined } = {}) {
        const now = yield* DateTime.now
        const ofUser = <C extends typeof intents.userId | typeof agents.userId>(column: C) =>
          options.userId === undefined ? undefined : eq(column, options.userId as `user_${string}`)

        const waiting = yield* db.select().from(intents).where(and(
          eq(intents.status, "waiting"),
          isNotNull(intents.agentId),
          ofUser(intents.userId),
          lt(intents.createdAt, DateTime.subtract(now, { hours: WAITING_HOURS }))
        )).pipe(Effect.orDie)
        for (const row of waiting) {
          const names = { agent: yield* agentName(row.agentId), stock: stockName }
          yield* notifications.add(row.userId as UserId, notificationOfWaiting(toIntent(row), names))
        }

        const expiring = yield* db.select().from(intents).where(and(
          inArray(intents.status, ["needsApproval", "awaitingSignature"]),
          or(isNotNull(intents.agentId), eq(intents.source, "automation")),
          ofUser(intents.userId),
          between(intents.expiresAt, now, DateTime.add(now, { hours: EXPIRING_HOURS }))
        )).pipe(Effect.orDie)
        for (const row of expiring) {
          const names = { agent: yield* agentName(row.agentId), stock: stockName }
          yield* notifications.add(row.userId as UserId, notificationOfExpiring(toIntent(row), names))
        }

        const ending = yield* db.select({ agent: agents, session: agentSessions }).from(agents)
          .innerJoin(agentSessions, eq(agentSessions.id, agents.currentSessionId))
          .where(and(
            eq(agents.status, "active"),
            ofUser(agents.userId),
            between(agentSessions.validUntil, now, DateTime.add(now, { days: 7 }))
          )).pipe(Effect.orDie)
        for (const { agent, session } of ending) {
          const validUntil = session.validUntil!
          const days = DateTime.isLessThanOrEqualTo(validUntil, DateTime.add(now, { days: 1 })) ? 1 : 7
          yield* notifications.add(
            agent.userId as UserId,
            notificationOfSessionEnding({ id: agent.id as AgentId, name: agent.name }, {
              sessionId: session.id,
              validUntil,
              days
            })
          )
        }

        // A paid plan ending within a week, or ended within two days, with no later payment after it: nothing
        // renews by itself, so the user is told a week and a day before, and once when it has ended.
        const later = alias(billingPayments, "later")
        const lastPaid = (window: ReturnType<typeof between>) =>
          db.select().from(billingPayments).where(and(
            eq(billingPayments.status, "paid"),
            options.userId === undefined ? undefined : eq(billingPayments.userId, options.userId as `user_${string}`),
            window,
            notExists(
              db.select().from(later).where(and(
                eq(later.userId, billingPayments.userId),
                eq(later.status, "paid"),
                gt(later.until, billingPayments.until)
              ))
            )
          )).pipe(Effect.orDie)
        for (const row of yield* lastPaid(between(billingPayments.until, now, DateTime.add(now, { days: 7 })))) {
          const days = DateTime.isLessThanOrEqualTo(row.until, DateTime.add(now, { days: 1 })) ? 1 : 7
          yield* notifications.add(
            row.userId as UserId,
            notificationOfPlanEnding({ paymentId: row.id, plan: row.plan, until: row.until, days })
          )
        }
        for (const row of yield* lastPaid(between(billingPayments.until, DateTime.subtract(now, { days: 2 }), now))) {
          yield* notifications.add(
            row.userId as UserId,
            notificationOfPlanEnded({ paymentId: row.id, plan: row.plan, until: row.until })
          )
          yield* analytics.capture(row.userId as UserId, { _tag: "plan_lapsed", plan: row.plan }, {
            id: `${row.id}:lapsed`,
            at: row.until
          })
        }
      })

      const digest = Effect.fn("Reminders.digest")(function*(options: { readonly userId?: UserId | undefined } = {}) {
        const now = yield* DateTime.now
        const from = DateTime.subtract(now, { days: 1 })
        const owners = yield* db.selectDistinct({ userId: notificationsTable.userId, timeZone: users.timeZone })
          .from(notificationsTable)
          .innerJoin(users, eq(users.id, notificationsTable.userId))
          .where(and(
            gte(notificationsTable.createdAt, from),
            options.userId === undefined ? undefined : eq(notificationsTable.userId, options.userId as `user_${string}`)
          )).pipe(Effect.orDie)

        for (const { timeZone, userId } of owners) {
          const day = digestDue(now, timeZone ?? "UTC")
          if (day === undefined) continue
          const settings = yield* notifications.settings(userId as UserId)
          const held = new Set(settings.rules.filter((rule) => rule.digest).map((rule) => rule.kind))
          if (held.size === 0) continue
          const since = yield* notifications.since(userId as UserId, from)
          const draft = digestOf(day, since.filter((notification) => held.has(notification.kind)))
          if (draft !== undefined) yield* notifications.add(userId as UserId, draft)
        }
      })

      return Reminders.of({ remind, digest })
    })
  )
}
