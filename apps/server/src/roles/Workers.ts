// The worker roles, each hosting its shard group: `trading` (the account desks and lanes, intents, settlement, gas
// and sending), `automations` (watchers, schedules, runs), `assistant` (conversations, tools, memory) and `notify`
// (fanout and delivery). Their entities and workflows join here as phases 10 to 14 rebuild them on this platform;
// until then a worker holds its shards and answers health.
import * as Layer from "effect/Layer"

/** `trading`'s entities, workflows and services. */
export const TradingLive = Layer.empty

/** `automations`'s. */
export const AutomationsLive = Layer.empty

/** `assistant`'s. */
export const AssistantLive = Layer.empty

/** `notify`'s. */
export const NotifyLive = Layer.empty
