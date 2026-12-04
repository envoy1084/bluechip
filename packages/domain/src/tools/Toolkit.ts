/**
 * bluechip's toolkit: every tool the model can use, the same on every surface (the web chat now, chat platforms and
 * MCP clients later). Handlers live in the server; research (Anthropic's web search) is added there, because the
 * provider runs it.
 *
 * @since 0.0.0
 */
import * as Toolkit from "effect/ai/Toolkit"
import { AccountToolkit } from "./AccountTools.ts"
import {
  ChangeAgentPolicies,
  CopyAgent,
  DraftAgent,
  ExplainDecision,
  GetAgent,
  ListAgents,
  PauseAgent,
  PauseAll,
  RemoveAgent,
  RenewAgent,
  ResumeAgent
} from "./AgentTools.ts"
import { CreateAutomation, ListAutomations, PauseAutomation } from "./AutomationTools.ts"
import { FeedbackToolkit } from "./FeedbackTools.ts"
import { GetStockFacts, SearchHelp } from "./KnowledgeTools.ts"
import { GetActivity, GetPortfolio, GetPrices, GetQuote, GetStock } from "./MarketTools.ts"
import { Forget, ListMemories, Remember, SearchMemory } from "./MemoryTools.ts"
import { PerformanceToolkit } from "./PerformanceTools.ts"
import { CheckAgentSpec, ListPolicies, ListTemplates, SaveTemplate } from "./PolicyTools.ts"
import { ProposeRebalance, ProposeTrades, ProposeWithdrawal } from "./TradeTools.ts"

/**
 * Every tool but the performance, account and feedback tools, which the server implements on their own.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const CoreToolkit = Toolkit.make(
  GetPortfolio,
  GetPrices,
  GetQuote,
  GetStock,
  GetStockFacts,
  GetActivity,
  ListAgents,
  GetAgent,
  ExplainDecision,
  ListPolicies,
  ListTemplates,
  CheckAgentSpec,
  ProposeTrades,
  ProposeRebalance,
  ProposeWithdrawal,
  PauseAgent,
  ResumeAgent,
  PauseAll,
  SaveTemplate,
  DraftAgent,
  ChangeAgentPolicies,
  CopyAgent,
  RenewAgent,
  RemoveAgent,
  Remember,
  Forget,
  ListMemories,
  SearchMemory,
  SearchHelp,
  ListAutomations,
  CreateAutomation,
  PauseAutomation
)

/**
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const BluechipToolkit = Toolkit.merge(CoreToolkit, PerformanceToolkit, AccountToolkit, FeedbackToolkit)

/**
 * The name the server gives Anthropic's web search tool in the toolkit it runs (`AnthropicTool.WebSearch_20250305`):
 * a `read` tool whose results are untrusted text.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const RESEARCH_TOOL = "AnthropicWebSearch"

/**
 * The name the server gives Anthropic's tool search (`AnthropicTool.ToolSearchBM25_20251119`), which finds the tools it
 * sends deferred.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const TOOL_SEARCH = "AnthropicToolSearchBM25"
