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

/** A note of yours when Nvidia falls 3% from yesterday's close, waiting `cooldownMinutes` between runs. */
export const nvdaDropNote = (cooldownMinutes: number) =>
  new AutomationDraft({
    name: "Nvidia drop",
    agentId: null,
    trigger: {
      type: "priceMove",
      config: { symbol: "NVDA", reference: "previousClose", bps: 300, direction: "down" }
    },
    conditions: [],
    action: { type: "notify", config: { message: "Nvidia fell." } },
    settings: { ...DEFAULT_SETTINGS, cooldownMinutes }
  } as never)

/** A daily 09:00 sale of half your Nvidia: an action that only sells. */
export const morningSale = new AutomationDraft({
  name: "Morning sale",
  agentId: null,
  trigger: { type: "schedule", config: { days: [], time: "09:00" as never, timeZone: "UTC" as never } },
  conditions: [],
  action: { type: "sellShare", config: { symbol: "NVDA", bps: 5_000 } },
  settings: DEFAULT_SETTINGS
} as never)
