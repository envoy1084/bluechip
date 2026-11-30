import { AutomationDraft } from "@bluechip/domain/automations/Automation"
import type { TriggerData } from "@bluechip/domain/automations/Run"
import { DEFAULT_SETTINGS } from "@bluechip/domain/automations/Settings"
import type { AgentId } from "@bluechip/domain/Ids"

/** A daily 09:00 note, yours or `agentId`'s: no conditions, nothing traded. */
export const morningNote = (agentId: AgentId | null) =>
  new AutomationDraft({
    name: "Morning note",
    agentId,
    trigger: { type: "schedule", config: { days: [], time: "09:00" as never, timeZone: "UTC" as never } },
    conditions: [],
    action: { type: "notify", config: { message: "Good morning." } },
    settings: DEFAULT_SETTINGS
  } as never)

/** What fired a schedule, as its watcher says it. */
export const scheduleFired: TriggerData = {
  summary: "Its scheduled time came.",
  symbol: null,
  price: null,
  newsItemId: null
}
