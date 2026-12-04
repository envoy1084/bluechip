// The mock API's agents groups: agents, policies and templates, and automations, each answered from the preview
// world's agents slice (`server/agents/`), and an agent's public profile.
import * as Layer from "effect/Layer"
import { AgentsHandlers } from "./agents/AgentsHandlers.ts"
import { AutomationsHandlers } from "./agents/AutomationsHandlers.ts"
import { PoliciesHandlers } from "./agents/PoliciesHandlers.ts"
import { PublicHandlers } from "./agents/PublicHandlers.ts"

export const AgentsGroupsLive = Layer.mergeAll(AgentsHandlers, PoliciesHandlers, AutomationsHandlers, PublicHandlers)
