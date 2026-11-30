// The worker roles, each hosting its shard group's entities and workflows: `trading` (the account desks and their
// intents' workflow), `automations` (firing a run, and portfolio triggers from the event log), `assistant` (answering
// chat messages, the help center's knowledge) and `notify` (notifications from the event log, and delivering them).
// Their schedules and singletons are `control`'s, which hosts the `singletons` group.
import * as Layer from "effect/Layer"
import { FireAutomationLive } from "../modules/automations/FireAutomation.ts"
import { PortfolioTriggers } from "../modules/automations/watchers/PortfolioTriggers.ts"
import { AnswerChatMessageLive } from "../modules/channels/BotHandlers.ts"
import { DeskLive } from "../modules/intents/Desk.ts"
import { Knowledge } from "../modules/knowledge/Knowledge.ts"
import { DeliverNotificationLive } from "../modules/notifications/Deliveries.ts"
import { EventNotificationsLive } from "../modules/notifications/EventNotifications.ts"
import { whenScheduled } from "./Schedules.ts"

/** `trading`'s entities and workflows. */
export const TradingLive = DeskLive

/** `automations`'s. */
export const AutomationsLive = Layer.mergeAll(FireAutomationLive, whenScheduled(PortfolioTriggers.live))

/** `assistant`'s. */
export const AssistantLive = Layer.mergeAll(AnswerChatMessageLive, Knowledge.refreshOnStart)

/** `notify`'s. */
export const NotifyLive = Layer.mergeAll(DeliverNotificationLive, EventNotificationsLive)
