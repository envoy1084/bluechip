import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { AgentRequest, MAX_NAME_LENGTH } from "@bluechip/domain/agents/Agent"
import type { Card } from "@bluechip/domain/assistant/Card"
import { AutomationDraft, describeAutomation } from "@bluechip/domain/automations/Automation"
import { defaultAutomations } from "@bluechip/domain/automations/Templates"
import type { LimitReached, Paused } from "@bluechip/domain/Errors"
import { type Address, Address as AddressSchema, type AgentId, RequestId, SavedTemplateId } from "@bluechip/domain/Ids"
import { describeDecision } from "@bluechip/domain/intents/Describe"
import { type Intent, IntentRequest, type Leg } from "@bluechip/domain/intents/Intent"
import { rebalanceLegs } from "@bluechip/domain/intents/RebalanceLegs"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { Recipient } from "@bluechip/domain/names/Recipient"
import { limitSentence } from "@bluechip/domain/plans/Limits"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import {
  catalogInfo,
  compareSpecs,
  complete,
  describeSpec,
  SpecCheck,
  specCheck
} from "@bluechip/domain/policies/Catalog"
import { formatDollars } from "@bluechip/domain/policies/Format"
import { configOf } from "@bluechip/domain/policies/Policy"
import { rebalance } from "@bluechip/domain/policies/Rebalance"
import { TemplateId } from "@bluechip/domain/policies/Templates"
import { Caller, ToolProblem } from "@bluechip/domain/tools/Caller"
import { applyPatch, draftAgentSpec, type PatchedSpec, type SpecDraft } from "@bluechip/domain/tools/SpecPatch"
import { BluechipToolkit, CoreToolkit } from "@bluechip/domain/tools/Toolkit"
import type { ProposedTrade } from "@bluechip/domain/tools/TradeTools"
import * as AnthropicTool from "@effect/ai-anthropic/AnthropicTool"
import type * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { randomUUID } from "node:crypto"
import { getAddress, isAddress } from "viem"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { AssistantTradesHeld, count } from "../../platform/telemetry/Metrics.ts"
import { Activity } from "../activity/Activity.ts"
import { AgentRequests } from "../agents/AgentRequests.ts"
import { Agents } from "../agents/Agents.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { Automations } from "../automations/Automations.ts"
import { Intents, type PlanInput } from "../intents/Intents.ts"
import { AgentJournal } from "../journal/AgentJournal.ts"
import { Knowledge } from "../knowledge/Knowledge.ts"
import { MarketPrices } from "../market/MarketPrices.ts"
import { Quoter } from "../market/Quoter.ts"
import { Stocks } from "../market/Stocks.ts"
import { Memories } from "../memory/Memories.ts"
import { Recall } from "../memory/Recall.ts"
import { AgentNames } from "../names/AgentNames.ts"
import { EnsNames } from "../names/EnsNames.ts"
import { SavedTemplates } from "../policies/SavedTemplates.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { valueHoldings } from "../portfolio/Valuation.ts"
import { AccountToolsLive } from "./AccountTools.ts"
import { Cards } from "./Cards.ts"
import { FeedbackToolsLive } from "./FeedbackTools.ts"
import { PerformanceToolsLive } from "./PerformanceTools.ts"

// The tools few turns use whose schemas are most of the catalog (an automation's every trigger, condition and action,
// an agent's every rule): sent deferred, so a turn reads them only once tool search finds them.
const deferred = <T extends Tool.Any>(tool: T): T => tool.annotate(AnthropicTool.DeferLoading, true) as T

/**
 * The toolkit the assistant runs: bluechip's tools, the largest deferred behind Anthropic's tool search, and Anthropic's
 * web search (`research`), which Anthropic runs and whose results are untrusted text.
 */
export const AssistantToolkit = Toolkit.merge(
  BluechipToolkit,
  Toolkit.make(
    deferred(BluechipToolkit.tools.createAutomation),
    deferred(BluechipToolkit.tools.checkAgentSpec),
    deferred(BluechipToolkit.tools.saveTemplate),
    deferred(BluechipToolkit.tools.draftAgent),
    deferred(BluechipToolkit.tools.changeAgentPolicies)
  ),
  Toolkit.make(AnthropicTool.WebSearch_20250305({ maxUses: 3 }), AnthropicTool.ToolSearchBM25_20251119())
)

type Failure =
  | ToolProblem
  | { readonly _tag: "NotFound"; readonly resource: string; readonly id: string }
  | { readonly _tag: "Conflict"; readonly reason: string }
  | { readonly _tag: "InvalidSpec"; readonly problems: ReadonlyArray<{ readonly message: string }> }
  | { readonly _tag: "InvalidAutomation"; readonly problems: ReadonlyArray<{ readonly message: string }> }
  | { readonly _tag: "InsufficientCash"; readonly available: bigint }
  | { readonly _tag: "InsufficientShares"; readonly symbol: string }
  | { readonly _tag: "NotTradable"; readonly symbol: string }
  | { readonly _tag: "QuoteUnavailable"; readonly symbol: string; readonly reason: string }
  | { readonly _tag: "PriceCheckFailed"; readonly symbol: string }
  | { readonly _tag: "Unavailable" | "ChainError" | "AlpacaError" }
  | LimitReached
  | Paused

// What a service's failure means to the model, in words it can pass on.
const problemOf = (failure: Failure): ToolProblem => {
  switch (failure._tag) {
    case "ToolProblem":
      return failure
    case "LimitReached":
      return new ToolProblem({ problem: limitSentence(failure, null) })
    case "Paused":
      return new ToolProblem({ problem: `bluechip has paused trading for now: ${failure.reason}` })
    case "NotFound":
      return new ToolProblem({ problem: `There is no ${failure.resource} ${failure.id} for this user.` })
    case "Conflict":
      return new ToolProblem({
        problem: failure.reason === "agentBusy" ?
          "The agent can't do that now: it isn't active, is paused, or has a change on its way." :
          `That can't be done now (${failure.reason}).`
      })
    case "InvalidSpec":
      return new ToolProblem({
        problem: `The policies have problems: ${failure.problems.map((p) => p.message).join(" ")}`
      })
    case "InvalidAutomation":
      return new ToolProblem({
        problem: `The automation has problems: ${failure.problems.map((p) => p.message).join(" ")}`
      })
    case "InsufficientCash":
      return new ToolProblem({ problem: `Not enough cash: ${formatDollars(failure.available)} available.` })
    case "InsufficientShares":
      return new ToolProblem({ problem: `The user doesn't hold that many ${failure.symbol} shares.` })
    case "NotTradable":
      return new ToolProblem({ problem: `${failure.symbol} has no pool to trade in.` })
    case "QuoteUnavailable":
      return new ToolProblem({ problem: `No quote for ${failure.symbol} right now (${failure.reason}).` })
    case "PriceCheckFailed":
      return new ToolProblem({ problem: `${failure.symbol}'s pool price is too far from Chainlink's to trade now.` })
    default:
      return new ToolProblem({ problem: "Base or a price source isn't answering; try again in a moment." })
  }
}

const problem = (text: string) => new ToolProblem({ problem: text })

const legOf = (
  trade: typeof ProposedTrade.Type,
  held: (symbol: StockSymbol) => bigint
): Effect.Effect<Leg, ToolProblem> => {
  if (trade.side === "buy") {
    if (trade.dollars === null || trade.dollars <= 0) {
      return Effect.fail(problem("A buy needs a positive number of dollars."))
    }
    const usdc = Usdc.make(BigInt(Math.round(trade.dollars * 1e6)))
    return Effect.succeed({ symbol: trade.symbol, side: "buy", amount: { usdc } })
  }

  const shares = trade.all ?
    held(trade.symbol) :
    trade.shares === null ?
    BigInt(0) :
    BigInt(Math.round(trade.shares * 1e8))
  if (shares <= BigInt(0)) {
    return Effect.fail(problem(trade.all ? `No ${trade.symbol} shares are held.` : `A ${trade.side} needs shares.`))
  }
  if (trade.side === "switch" && (trade.to === null || trade.to === trade.symbol)) {
    return Effect.fail(problem("A switch needs another stock to buy."))
  }
  // A switch's sale; its buy is added once the sale is quoted.
  return Effect.succeed({ symbol: trade.symbol, side: "sell", amount: { shares: Shares.make(shares) } })
}

const fromPatch = ({ problems, spec }: PatchedSpec): Effect.Effect<AgentSpec, ToolProblem> =>
  problems.length === 0 ?
    Effect.succeed(spec) :
    Effect.fail(problem(`The policies have problems: ${problems.map((p) => `${p.policy}: ${p.message}`).join(" ")}`))

/**
 * The core toolkit's handlers on bluechip's services, for the user in `Caller`. Read tools read; propose tools create
 * intents (the desk decides them); configure tools store a pending card; sign tools prepare a signing request and stop
 * there, so only the user's passkey completes them.
 */
export const CoreToolsLive = CoreToolkit.toLayer(Effect.gen(function*() {
  const balances = yield* AccountBalances
  const market = yield* MarketPrices
  const stockList = yield* Stocks
  const quoter = yield* Quoter
  const activity = yield* Activity
  const agents = yield* Agents
  const requests = yield* AgentRequests
  const intents = yield* Intents
  const templates = yield* SavedTemplates
  const memories = yield* Memories
  const recall = yield* Recall
  const journal = yield* AgentJournal
  const knowledge = yield* Knowledge
  const cards = yield* Cards
  const ens = yield* EnsNames
  const agentNames = yield* AgentNames
  const live = yield* LiveEvents
  const automations = yield* Automations
  const analytics = yield* Analytics
  const { stocks } = yield* ChainDeployment
  const nameOf = (symbol: StockSymbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol

  const card = (input: Parameters<typeof cards.create>[2]) =>
    Effect.flatMap(Caller, (caller) => cards.create(caller, caller.conversationId, input))

  const portfolio = Effect.gen(function*() {
    const caller = yield* Caller
    const holdings = yield* balances.of(caller.account as Address & `0x${string}`)
    return valueHoldings(holdings, yield* market.prices, yield* DateTime.now)
  })

  const agentSpec = Effect.fnUntraced(function*(agentId: AgentId) {
    const agent = yield* agents.find(yield* Caller, agentId)
    return { agent, spec: complete(agent.pendingSpec ?? agent.spec) }
  })

  // Creates the plan's intents. The user's trades come back prepared together: one card, one Face ID. An agent's are
  // each decided by its policies; this waits briefly for those decisions, so the cards and the model see the outcome
  // (a decision that takes longer arrives as `IntentChanged`). In a turn that read text from outside bluechip, an
  // agent's trades wait for the user's approval whatever its policies allow: that text may have asked for them.
  //
  // Once its intents exist, a stop (Stop, the client gone) can't cut it short: their cards are made and handed to the
  // turn, which shows them even when the tool's result never arrives. Its request is the tool call's, so the same call
  // run again makes nothing twice.
  const propose = Effect.fnUntraced(function*(
    agentId: AgentId | null,
    legs: ReadonlyArray<Leg>,
    reason: string,
    toolCallId: string | undefined
  ) {
    const caller = yield* Caller
    const callId = toolCallId ?? randomUUID()
    const untrusted = agentId === null ? null : yield* caller.untrustedBefore(toolCallId)
    const changes = yield* live.subscribe(caller.id)
    const plan: PlanInput = {
      requestId: `assistant:${callId}`,
      agentId,
      legs,
      reason,
      source: caller.source,
      sourceId: caller.conversationId ?? undefined,
      ask: untrusted !== null
    }

    return yield* Effect.uninterruptibleMask((restore) =>
      Effect.gen(function*() {
        const created = yield* intents.createPlan(caller, plan)
        if (untrusted !== null) {
          yield* count(AssistantTradesHeld, { source: untrusted })
          yield* analytics.capture(caller.id, { _tag: "assistant_trade_held", source: untrusted }, {
            id: plan.requestId
          })
        }
        if (created instanceof IntentRequest) {
          const made = [yield* card({ _tag: "Approval", intent: created.intent, request: created })]
          yield* caller.made(callId, made)
          return made
        }

        const decided = new Map<string, Intent>()
        yield* restore(changes.pipe(
          Stream.filter((event): event is Extract<typeof event, { _tag: "IntentChanged" }> =>
            event._tag === "IntentChanged" && created.some((intent) => intent.id === event.intent.id) &&
            event.intent.status !== "proposed" && event.intent.status !== "deciding"
          ),
          Stream.tap((event) => Effect.sync(() => decided.set(event.intent.id, event.intent))),
          Stream.takeUntil(() => decided.size === created.length),
          Stream.runDrain,
          Effect.timeoutOption("10 seconds")
        )).pipe(Effect.exit)
        const made: Array<Card> = []
        for (const intent of created) {
          made.push(yield* card({ _tag: "Trade", intent: decided.get(intent.id) ?? intent }))
        }
        yield* caller.made(callId, made)
        return made
      })
    )
  }, Effect.scoped)

  // A draft's spec, from a built-in template or one of the user's saved ones.
  const draftedSpec = Effect.fnUntraced(function*(draft: SpecDraft) {
    if (!Schema.is(SavedTemplateId)(draft.template)) return draftAgentSpec(draft)
    const saved = yield* templates.find(yield* Caller, draft.template)
    return draftAgentSpec(draft, saved.spec)
  })

  const asProblem = Effect.mapError(problemOf)

  return CoreToolkit.of({
    getPortfolio: Effect.fn("AssistantTools.getPortfolio")(function*() {
      return yield* portfolio
    }, asProblem),
    getPrices: Effect.fn("AssistantTools.getPrices")(function*({ symbols }) {
      const all = yield* stockList.list
      return symbols.length === 0 ? all : all.filter((stock) => symbols.includes(stock.symbol))
    }),
    getStock: Effect.fn("AssistantTools.getStock")(function*({ symbol }) {
      const stock = (yield* stockList.list).find((candidate) => candidate.symbol === symbol)
      if (stock === undefined) return yield* problem(`bluechip doesn't list ${symbol}.`)
      return stock
    }),
    getStockFacts: Effect.fn("AssistantTools.getStockFacts")(function*({ symbol }) {
      const facts = knowledge.stockFacts(symbol)
      if (facts === undefined) return yield* problem(`bluechip doesn't list ${symbol}.`)
      return facts
    }),
    searchHelp: Effect.fn("AssistantTools.searchHelp")(function*({ query }) {
      return yield* knowledge.search(query)
    }),
    getQuote: Effect.fn("AssistantTools.getQuote")(function*(params) {
      const leg = yield* legOf({ ...params, all: false, to: null }, () => BigInt(0))
      return yield* quoter.quote(
        "usdc" in leg.amount ?
          { symbol: leg.symbol, side: "buy", usdc: leg.amount.usdc } :
          { symbol: leg.symbol, side: "sell", shares: leg.amount.shares }
      )
    }, asProblem),
    getActivity: Effect.fn("AssistantTools.getActivity")(function*({ kind, period }) {
      const caller = yield* Caller
      return (yield* activity.list(caller.id, { kind, period, pageSize: 20 })).items
    }),

    listAgents: Effect.fn("AssistantTools.listAgents")(function*() {
      return yield* agents.list(yield* Caller)
    }),
    getAgent: Effect.fn("AssistantTools.getAgent")(function*({ agentId, show }) {
      const caller = yield* Caller
      switch (show) {
        case "rules": {
          const agent = yield* agents.find(caller, agentId)
          return { _tag: "rules", agent, description: describeSpec(agent.spec, nameOf) } as const
        }
        case "usage":
          return { _tag: "usage", usage: yield* agents.usage(caller, agentId) } as const
        case "history": {
          const sessions = yield* agents.sessions(caller, agentId)
          const page = yield* intents.list(caller, { agentId, pageSize: 10 })
          return { _tag: "history", sessions, intents: page.items } as const
        }
        case "journal": {
          const entries = yield* journal.read(caller, agentId, { limit: 10 })
          if (entries.length > 0) yield* caller.readUntrusted("journal")
          return { _tag: "journal", entries } as const
        }
      }
    }, asProblem),
    explainDecision: Effect.fn("AssistantTools.explainDecision")(function*({ intentId }) {
      const intent = yield* intents.find(yield* Caller, intentId)
      const explanation = intent.decision === null ?
        `It is ${intent.status} and hasn't been decided by policies.` :
        describeDecision(intent.decision)
      return { intent, explanation }
    }, asProblem),

    listPolicies: Effect.fn("AssistantTools.listPolicies")(function*() {
      return catalogInfo()
    }),
    listTemplates: Effect.fn("AssistantTools.listTemplates")(function*() {
      return yield* templates.list(yield* Caller)
    }),
    checkAgentSpec: Effect.fn("AssistantTools.checkAgentSpec")(function*({ agentId, changes, draft }) {
      if (agentId === null) {
        if (draft === null) return yield* problem("Give a draft for a new agent, or an agent to change.")
        const { problems, spec } = yield* draftedSpec(draft)
        return new SpecCheck({ ...specCheck(spec, null, nameOf), problems })
      }
      const current = yield* agentSpec(agentId)
      const { problems, spec } = applyPatch(current.spec, changes ?? {})
      return new SpecCheck({ ...specCheck(spec, current.spec, nameOf), problems })
    }, asProblem),

    proposeTrades: Effect.fn("AssistantTools.proposeTrades")(function*({ agentId, reason, trades }, { toolCallId }) {
      // Holdings are read only when a trade sells or switches everything held.
      const holdings = trades.some((trade) => trade.all) ? (yield* portfolio).holdings : []
      const held = (symbol: StockSymbol) => holdings.find((holding) => holding.symbol === symbol)?.shares ?? BigInt(0)
      // A switch is its sale and a buy of the other stock with the least the sale brings, in the same plan (sales go
      // first): two plain trades, each filled and counted as one.
      const legs: Array<Leg> = []
      for (const trade of trades) {
        const leg = yield* legOf(trade, held)
        legs.push(leg)
        if (trade.side !== "switch" || !("shares" in leg.amount)) continue
        const sale = yield* quoter.quote({ symbol: leg.symbol, side: "sell", shares: leg.amount.shares })
        legs.push({ symbol: trade.to!, side: "buy", amount: { usdc: Usdc.make(sale.minimumOut) } })
      }

      const stocks = legs.map((leg) => leg.symbol)
      const twice = stocks.find((symbol, index) => stocks.indexOf(symbol) !== index)
      if (twice !== undefined) {
        return yield* problem(`${nameOf(twice)} is in the plan twice: each stock once, or two proposals.`)
      }
      return yield* propose(agentId, legs, reason.trim(), toolCallId)
    }, asProblem),
    proposeRebalance: Effect.fn("AssistantTools.proposeRebalance")(function*({ agentId, reason }, { toolCallId }) {
      const { spec } = yield* agentSpec(agentId)
      const config = configOf(spec.policies, rebalance)
      if (config === undefined) return yield* problem("This agent doesn't keep a target mix.")

      const prices = new Map([...(yield* market.prices)].map(([symbol, price]) => [symbol, price.price]))
      const legs = rebalanceLegs(yield* portfolio, config, prices)
      // One plan: the agent sends it in waves, each within what it may spend at once.
      return legs.length === 0 ? [] : yield* propose(agentId, legs, reason.trim(), toolCallId)
    }, asProblem),

    pauseAgent: Effect.fn("AssistantTools.pauseAgent")(function*({ agentId }) {
      const agent = yield* agents.find(yield* Caller, agentId)
      return yield* card({
        _tag: "AgentControl",
        action: "pause",
        agentId,
        agentName: agent.name,
        status: "pending",
        agents: []
      })
    }, asProblem),
    resumeAgent: Effect.fn("AssistantTools.resumeAgent")(function*({ agentId }) {
      const agent = yield* agents.find(yield* Caller, agentId)
      return yield* card({
        _tag: "AgentControl",
        action: "resume",
        agentId,
        agentName: agent.name,
        status: "pending",
        agents: []
      })
    }, asProblem),
    pauseAll: Effect.fn("AssistantTools.pauseAll")(function*() {
      return yield* card({
        _tag: "AgentControl",
        action: "pauseAll",
        agentId: null,
        agentName: null,
        status: "pending",
        agents: []
      })
    }),
    proposeWithdrawal: Effect.fn("AssistantTools.proposeWithdrawal")(function*({ dollars, to }) {
      if (!(dollars > 0)) return yield* problem("A withdrawal sends more than $0.")
      const amount = Usdc.make(BigInt(Math.round(dollars * 1e6)))
      const typed = to.trim()
      const recipient = isAddress(typed, { strict: false }) ?
        new Recipient({
          name: getAddress(typed),
          address: AddressSchema.make(getAddress(typed)),
          source: "base",
          bluechip: false
        }) :
        yield* ens.resolve(typed).pipe(
          Effect.catchTag("NotFound", () => Effect.fail(problem(`${typed} isn't a name with an address to send to.`)))
        )
      return yield* card({ _tag: "Withdrawal", recipient, amount })
    }, asProblem),

    saveTemplate: Effect.fn("AssistantTools.saveTemplate")(function*({ agentId, draft, name }) {
      const source = agentId !== null ?
        yield* Effect.map(agentSpec(agentId), ({ agent, spec }) => ({ basedOn: agent.template, spec })) :
        draft !== null ?
        { basedOn: draft.template as string, spec: yield* fromPatch(yield* draftedSpec(draft)) } :
        yield* problem("Give an agent or a draft to save.")
      return yield* card({
        _tag: "SaveTemplate",
        name,
        basedOn: source.basedOn,
        spec: source.spec,
        description: describeSpec(source.spec, nameOf),
        status: "pending",
        template: null
      })
    }, asProblem),

    draftAgent: Effect.fn("AssistantTools.draftAgent")(function*({ draft, name }) {
      const spec = yield* fromPatch(yield* draftedSpec(draft))
      const request = yield* requests.create(yield* Caller, {
        requestId: randomUUID(),
        name,
        template: draft.template,
        spec
      })
      // What its template comes with, offered on the card; the kept ones start once it is live.
      const defaults = defaultAutomations(
        Schema.is(SavedTemplateId)(draft.template) ? null : draft.template,
        complete(spec),
        request.agent.id
      )
      return yield* card({
        _tag: "DraftAgent",
        agent: request.agent,
        request,
        description: describeSpec(spec, nameOf),
        automations: defaults.map((automation) => ({
          requestId: RequestId.make(randomUUID()),
          draft: automation,
          sentence: describeAutomation(automation, nameOf).sentence,
          kept: true,
          automationId: null
        }))
      })
    }, asProblem),
    copyAgent: Effect.fn("AssistantTools.copyAgent")(function*({ name }) {
      const preview = yield* agentNames.copyPreview(name).pipe(
        Effect.catchTag(
          "NotFound",
          () => Effect.fail(problem(`${name} isn't a public bluechip agent whose rules check out on chain.`))
        )
      )
      const title = preview.agentName.charAt(0).toUpperCase() + preview.agentName.slice(1)
      const request = yield* requests.create(yield* Caller, {
        requestId: randomUUID(),
        name: `${title} (copy)`.slice(0, MAX_NAME_LENGTH),
        template: Schema.is(TemplateId)(preview.template) ? preview.template : null,
        spec: preview.spec,
        copiedFrom: preview.from
      })
      return yield* card({
        _tag: "DraftAgent",
        agent: request.agent,
        request,
        description: describeSpec(preview.spec, nameOf)
      })
    }, asProblem),
    changeAgentPolicies: Effect.fn("AssistantTools.changeAgentPolicies")(function*({ agentId, changes }) {
      const current = yield* agentSpec(agentId)
      const spec = yield* fromPatch(applyPatch(current.spec, changes))
      const request = yield* requests.change(yield* Caller, agentId, { requestId: randomUUID(), spec })
      return yield* card({
        _tag: "PolicyChange",
        action: "update",
        agent: request.agent,
        request,
        changes: compareSpecs(current.spec, spec),
        description: describeSpec(spec, nameOf)
      })
    }, asProblem),
    renewAgent: Effect.fn("AssistantTools.renewAgent")(function*({ agentId }) {
      const request = yield* requests.renew(yield* Caller, agentId, randomUUID())
      return yield* card({
        _tag: "PolicyChange",
        action: "renew",
        agent: request.agent,
        request,
        changes: null,
        description: null
      })
    }, asProblem),
    // A draft has nothing onchain, so its removal waits for the user's confirmation instead of their passkey; a locked
    // agent's is prepared for the passkey.
    removeAgent: Effect.fn("AssistantTools.removeAgent")(function*({ agentId }) {
      const caller = yield* Caller
      const agent = yield* agents.find(caller, agentId)
      if (agent.status === "draft") {
        return yield* card({
          _tag: "AgentControl",
          action: "remove",
          agentId,
          agentName: agent.name,
          status: "pending",
          agents: []
        })
      }

      const removed = yield* requests.remove(caller, agentId, randomUUID())
      const signed = removed instanceof AgentRequest
      return yield* card({
        _tag: "PolicyChange",
        action: "remove",
        agent: signed ? removed.agent : removed,
        request: signed ? removed : null,
        changes: null,
        description: null
      })
    }, asProblem),

    // In a turn that read text from outside bluechip, that text may be what asked: the memory waits for the user.
    remember: Effect.fn("AssistantTools.remember")(function*({ agentId, kind, text }, { toolCallId }) {
      const caller = yield* Caller
      if (agentId !== null) yield* agents.find(caller, agentId)
      const confirmed = (yield* caller.untrustedBefore(toolCallId)) === null
      const memory = yield* memories.remember(caller, { kind, text, agentId, messageId: caller.messageId, confirmed })
      return yield* card(
        confirmed ?
          { _tag: "Memory", action: "saved", memory, status: "applied" } :
          { _tag: "Memory", action: "confirm", memory, status: "pending" }
      )
    }, asProblem),
    // The memory alone: the conversation it came from is deleted only from the memory page, by the user.
    forget: Effect.fn("AssistantTools.forget")(function*({ memoryId }) {
      const memory = yield* memories.remove(yield* Caller, memoryId, "assistant")
      return yield* card({ _tag: "Memory", action: "forgotten", memory, status: "applied" })
    }, asProblem),
    listMemories: Effect.fn("AssistantTools.listMemories")(function*() {
      return yield* memories.list(yield* Caller)
    }),
    searchMemory: Effect.fn("AssistantTools.searchMemory")(function*({ query }) {
      const caller = yield* Caller
      const hits = yield* recall.search(caller, { text: query, limit: 10 })
      if (hits.some((hit) => hit.kind === "journal")) yield* caller.readUntrusted("journal")
      return hits
    }),

    listAutomations: Effect.fn("AssistantTools.listAutomations")(function*({ agentId }) {
      return yield* automations.list(yield* Caller, agentId ?? undefined)
    }),
    createAutomation: Effect.fn("AssistantTools.createAutomation")(function*({ automationId, draft }) {
      const caller = yield* Caller
      const automation = new AutomationDraft(draft)
      if (automationId !== null) {
        const { automation: saved } = yield* automations.detail(caller, automationId)
        if (saved.agentId !== automation.agentId) return yield* problem("An automation's agent can't change.")
      }
      const check = yield* automations.check(caller, automation)
      if (check.problems.length > 0) {
        return yield* problem(
          `The automation has problems: ${
            check.problems.map((found) =>
              `${found.part}${found.field === null ? "" : `.${found.field}`}: ${found.message}`
            )
              .join(" ")
          }`
        )
      }
      return yield* card({
        _tag: "Automation",
        action: automationId === null ? "create" : "edit",
        automationId,
        draft: automation,
        description: check.description,
        status: "pending",
        automation: null
      })
    }, asProblem),
    pauseAutomation: Effect.fn("AssistantTools.pauseAutomation")(function*({ automationId, resume }) {
      const { automation } = yield* automations.detail(yield* Caller, automationId)
      return yield* card({
        _tag: "AutomationControl",
        action: resume ? "resume" : "pause",
        automationId,
        automationName: automation.name,
        status: "pending",
        automation: null
      })
    }, asProblem)
  })
}))

/** Every handler of bluechip's toolkit. */
export const AssistantToolsLive = Layer.mergeAll(
  CoreToolsLive,
  PerformanceToolsLive,
  AccountToolsLive,
  FeedbackToolsLive
)
