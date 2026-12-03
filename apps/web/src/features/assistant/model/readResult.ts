// What a read tool answered, decoded into the view its result card draws (`toolSummary` reads it too): a
// `Portfolio`, `Stock`s, an `Agent`. A view is named for the tool that once answered only it: `getPerformance` and
// `getAgent` answer several (one per call, as their parameters ask), and conversations stored before they did still
// name the old tools. A failed call answers with the problem it ran into.
import { Agent, AgentSession, AgentUsage } from "@bluechip/domain/agents/Agent"
import { Card } from "@bluechip/domain/assistant/Card"
import { Intent } from "@bluechip/domain/intents/Intent"
import { JournalEntry } from "@bluechip/domain/journal/Journal"
import {
  AgentPerformance,
  AutomationPerformance,
  PortfolioPerformance,
  StockPerformance
} from "@bluechip/domain/performance/Performance"
import { SpecDescription } from "@bluechip/domain/policies/Catalog"
import { ExplainDecision, GetAgent, ListAgents } from "@bluechip/domain/tools/AgentTools"
import { ListAutomations } from "@bluechip/domain/tools/AutomationTools"
import { GetStockFacts, SearchHelp } from "@bluechip/domain/tools/KnowledgeTools"
import { GetActivity, GetPortfolio, GetPrices, GetQuote, GetStock } from "@bluechip/domain/tools/MarketTools"
import { ListMemories, SearchMemory } from "@bluechip/domain/tools/MemoryTools"
import { ListPolicies, ListTemplates } from "@bluechip/domain/tools/PolicyTools"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

const READS = {
  getPortfolio: GetPortfolio.successSchema,
  getPerformance: PortfolioPerformance,
  getStock: GetStock.successSchema,
  getStockFacts: GetStockFacts.successSchema,
  getStockPerformance: StockPerformance,
  getPrices: GetPrices.successSchema,
  getQuote: GetQuote.successSchema,
  listAgents: ListAgents.successSchema,
  getAgent: Schema.Struct({ agent: Agent, description: SpecDescription }),
  getAgentUsage: AgentUsage,
  getAgentPerformance: AgentPerformance,
  getAgentHistory: Schema.Struct({ sessions: Schema.Array(AgentSession), intents: Schema.Array(Intent) }),
  getAgentJournal: Schema.Array(JournalEntry),
  getActivity: GetActivity.successSchema,
  explainDecision: ExplainDecision.successSchema,
  listAutomations: ListAutomations.successSchema,
  getAutomationPerformance: AutomationPerformance,
  listTemplates: ListTemplates.successSchema,
  listPolicies: ListPolicies.successSchema,
  listMemories: ListMemories.successSchema,
  searchMemory: SearchMemory.successSchema,
  searchHelp: SearchHelp.successSchema,
  // An action tool, read for the rebalance plan its cards make.
  proposeRebalance: Schema.Array(Card)
} as const

/** A view a result card draws. */
export type ReadTool = keyof typeof READS

/** One view's answer, by the view's name. */
export type ReadResult = { readonly [K in ReadTool]: { readonly tool: K; readonly value: (typeof READS)[K]["Type"] } }[
  ReadTool
]

/** The read result of one view, by name. */
export type ReadOf<K extends ReadTool> = Extract<ReadResult, { readonly tool: K }>

/** Whether a tool's calls have a result card. */
export const isReadTool = (name: string): name is ReadTool => Object.hasOwn(READS, name)

const decode = (view: ReadTool, result: unknown): ReadResult | null => {
  const schema: Schema.Codec<unknown, unknown, never, never> = READS[view]
  return Option.getOrNull(
    Option.map(
      Schema.decodeUnknownOption(Schema.toCodecJson(schema))(result),
      (value) => ({ tool: view, value }) as ReadResult
    )
  )
}

const AGENT_VIEWS = {
  rules: "getAgent",
  usage: "getAgentUsage",
  history: "getAgentHistory",
  journal: "getAgentJournal"
}

const agentShows = Schema.toCodecJson(GetAgent.successSchema)

/**
 * The view a call of `name` with `params` draws, before it answers: what a running or failed call's card says it was
 * reading. `null` for a tool without a result card.
 */
export const readViewOf = (name: string, params: unknown): ReadTool | null => {
  if (name === "getPerformance" && Predicate.isObject(params)) {
    const given = (key: string) => Predicate.hasProperty(params, key) && params[key] !== null
    if (given("symbol")) return "getStockPerformance"
    if (given("agentId")) return "getAgentPerformance"
    if (given("automationId")) return "getAutomationPerformance"
  }
  if (name === "getAgent" && Predicate.hasProperty(params, "show") && Predicate.isString(params.show)) {
    const view = AGENT_VIEWS[params.show as keyof typeof AGENT_VIEWS]
    if (view !== undefined) return view as ReadTool
  }
  return isReadTool(name) ? name : null
}

/**
 * The answer of a read tool from the JSON it returned (amounts as strings, times as ISO dates), as the view its card
 * draws, or `null` for a tool without a result card or a result that doesn't decode.
 */
export const readResult = (name: string, result: unknown): ReadResult | null => {
  if (name === "getPerformance") {
    for (
      const view of [
        "getStockPerformance",
        "getAgentPerformance",
        "getAutomationPerformance",
        "getPerformance"
      ] as const
    ) {
      const read = decode(view, result)
      if (read !== null) return read
    }
    return null
  }
  if (name === "getAgent" && Predicate.hasProperty(result, "_tag")) {
    return Option.getOrNull(Option.map(Schema.decodeUnknownOption(agentShows)(result), (read): ReadResult => {
      switch (read._tag) {
        case "rules":
          return { tool: "getAgent", value: { agent: read.agent, description: read.description } }
        case "usage":
          return { tool: "getAgentUsage", value: read.usage }
        case "history":
          return { tool: "getAgentHistory", value: { sessions: read.sessions, intents: read.intents } }
        case "journal":
          return { tool: "getAgentJournal", value: read.entries }
      }
    }))
  }
  return isReadTool(name) ? decode(name, result) : null
}

/** What a failed call said went wrong (its `ToolProblem`), or `null` when it said nothing readable. */
export const problemOf = (result: unknown): string | null =>
  Option.getOrNull(
    Option.map(
      Schema.decodeUnknownOption(Schema.Struct({ problem: Schema.String }))(result),
      ({ problem }) => problem
    )
  )
