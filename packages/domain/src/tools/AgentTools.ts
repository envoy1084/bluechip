/**
 * Tools over your agents: reading them (read), pausing and resuming them (configure, a card you confirm), and
 * drafting, changing, renewing or removing them (sign, a card only your Face ID completes).
 *
 * @since 0.0.0
 */
import * as Tool from "effect/ai/Tool"
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { Agent, AgentName, AgentSession, AgentUsage } from "../agents/Agent.ts"
import { Card, describeCard } from "../assistant/Card.ts"
import { Intent } from "../intents/Intent.ts"
import { JournalEntry } from "../journal/Journal.ts"
import { SpecDescription } from "../policies/Catalog.ts"
import { formatEther, listNames } from "../policies/Format.ts"
import { Caller, ToolProblem } from "./Caller.ts"
import { AgentIdParam, IntentIdParam } from "./Params.ts"
import { Risk } from "./Risk.ts"
import { SpecDraft, SpecPatch } from "./SpecPatch.ts"
import { say, usd } from "./Words.ts"

const AgentParameters = Schema.Struct({
  agentId: AgentIdParam
})

const stocksOf = (agent: Agent): ReadonlyArray<string> => {
  const trade = agent.spec.policies.find((entry) => entry.id === "trade")
  return trade?.id === "trade" ? trade.config.stocks : []
}

const cardOutput = (card: Card) => say(describeCard(card))

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ListAgents = Tool.make("listAgents", {
  description: "The user's agents: id, name, status, whether paused, and the stocks each trades.",
  success: Schema.Array(Agent),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (agents) =>
    say(
      agents.length === 0 ?
        "The user has no agents yet." :
        agents.map((agent) =>
          `${agent.id} "${agent.name}": ${agent.status}${agent.paused ? ", paused" : ""}, ` +
          `trades ${listNames(stocksOf(agent))}`
        )
    )
}).annotate(Risk, "read")

/**
 * An agent's rules in words: what it can do on its own and what it never does.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const AgentRules = Schema.TaggedStruct("rules", { agent: Agent, description: SpecDescription })

/**
 * What an agent has used of its limits, read onchain.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const AgentUsed = Schema.TaggedStruct("usage", { usage: AgentUsage })

/**
 * An agent's sessions and latest trades.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const AgentHistory = Schema.TaggedStruct("history", {
  sessions: Schema.Array(AgentSession),
  intents: Schema.Array(Intent)
})

/**
 * An agent's journal, newest first.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const AgentJournalRead = Schema.TaggedStruct("journal", { entries: Schema.Array(JournalEntry) })

/**
 * One agent, as `show` asks: its rules, what it has used, its history or its journal.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const GetAgent = Tool.make("getAgent", {
  description: "One agent. show: \"rules\", what it can do on its own and never does; \"usage\", what it has used " +
    "of its limits onchain (today's budget, trades today, this week's slippage and gas); \"history\", each lock, " +
    "change and renewal of its rules and its latest 10 trades; \"journal\", its latest 10 journal entries, what it " +
    "did and why, to answer what an agent did, when and why.",
  parameters: Schema.Struct({
    agentId: AgentIdParam,
    show: Schema.Literals(["rules", "usage", "history", "journal"])
  }),
  success: Schema.Union([AgentRules, AgentUsed, AgentHistory, AgentJournalRead]),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (read) => {
    switch (read._tag) {
      case "rules":
        return say([
          `${read.agent.id} "${read.agent.name}": ${read.agent.status}${read.agent.paused ? ", paused" : ""}.`,
          "It can:",
          ...read.description.can.map((line) => `- ${line}`),
          "It never:",
          ...read.description.never.map((line) => `- ${line}`)
        ])
      case "usage":
        return say(read.usage.policies.map((policy) => {
          const amount = (value: bigint) =>
            policy.unit === "usd" ? usd(value) : policy.unit === "wei" ? formatEther(value) : String(value)
          return `${policy.policy}: ${amount(policy.used)} used` +
            (policy.limit === null ? "" : ` of ${amount(policy.limit)} (${policy.unit})`)
        }))
      case "history":
        return say([
          ...read.sessions.map((session) => `Session ${session.id}: ${session.status}, by ${session.createdBy}`),
          ...read.intents.map((intent) =>
            `Trade ${intent.id}: ${intent.leg.side} ${intent.leg.symbol}, ${intent.status}`
          )
        ])
      case "journal":
        return say(
          read.entries.length === 0 ?
            "Nothing in its journal yet." :
            read.entries.map((entry) => `${DateTime.formatIso(entry.at)}: ${entry.entry}`)
        )
    }
  }
}).annotate(Risk, "read")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ExplainDecision = Tool.make("explainDecision", {
  description: "Why a trade was blocked, is waiting or needs approval, in words, with the policy that decided it.",
  parameters: Schema.Struct({ intentId: IntentIdParam }),
  success: Schema.Struct({ intent: Intent, explanation: Schema.String }),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: ({ explanation, intent }) => say(`${intent.id} is ${intent.status}. ${explanation}`)
}).annotate(Risk, "read")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const PauseAgent = Tool.make("pauseAgent", {
  description: "Asks the user to confirm pausing an agent: once they confirm, bluechip sends none of its trades. Its " +
    "policies stay locked onchain. Nothing changes until they confirm.",
  parameters: AgentParameters,
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "configure").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ResumeAgent = Tool.make("resumeAgent", {
  description: "Asks the user to confirm resuming a paused agent; it trades again once they confirm.",
  parameters: AgentParameters,
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "configure").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const PauseAll = Tool.make("pauseAll", {
  description: "Asks the user to confirm pausing every agent at once; applied once they confirm.",
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "configure").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const DraftAgent = Tool.make("draftAgent", {
  description: "Drafts a new agent from a template and preset, with the user's stocks and any policy changes. " +
    "Returns what it can and never does and the automations it comes with: tell the user its key limits in words. " +
    "It is locked onchain only when the user approves it with Face ID; check it with checkAgentSpec first when " +
    "unsure.",
  parameters: Schema.Struct({ name: AgentName, draft: SpecDraft }),
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "sign")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const CopyAgent = Tool.make("copyAgent", {
  description: "Drafts a copy of a public bluechip agent, by its name (momentum.alice.bchip.eth or momentum.alice): " +
    "its rules are read from its name and checked against Base, then fitted to the user's account (a venue the " +
    "user's network doesn't offer is left out). It is locked onchain only when the user approves it with Face ID. " +
    "Tell the user whose agent it copies, its key limits in words, and anything copying changed.",
  parameters: Schema.Struct({
    name: Schema.String.annotate({ description: "The public agent's name." })
  }),
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "sign").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ChangeAgentPolicies = Tool.make("changeAgentPolicies", {
  description: "Prepares a change to an active agent's policies for the user's Face ID. Returns what changes, " +
    "policy by policy, and whether it loosens or tightens the agent: tell the user that in words.",
  parameters: Schema.Struct({ agentId: AgentIdParam, changes: SpecPatch }),
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "sign")

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const RenewAgent = Tool.make("renewAgent", {
  description: "Prepares a renewal of an agent's session (the same key and policies, 90 more days) for the " +
    "user's Face ID.",
  parameters: AgentParameters,
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "sign").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const RemoveAgent = Tool.make("removeAgent", {
  description: "Prepares the removal of an agent (revoking its session onchain) for the user's Face ID. A draft, " +
    "never live, waits for the user to confirm its removal instead.",
  parameters: AgentParameters,
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: cardOutput
}).annotate(Risk, "sign").annotate(Tool.Strict, true)
