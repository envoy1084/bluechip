import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { spentFor } from "@bluechip/domain/assistant/Budget"
import { type Card, describeCard, isPending } from "@bluechip/domain/assistant/Card"
import {
  MAX_MESSAGE_LENGTH,
  type Message,
  type MessagePart,
  type Surface
} from "@bluechip/domain/assistant/Conversation"
import { AssistantModel, turnModel } from "@bluechip/domain/assistant/Models"
import { CARD_EVENT, CardEvent } from "@bluechip/domain/assistant/RunEvents"
import { systemPrompt } from "@bluechip/domain/assistant/SystemPrompt"
import { type LimitReached, NotFound, type Paused } from "@bluechip/domain/Errors"
import type { FeedbackAbout } from "@bluechip/domain/feedback/Feedback"
import { type AgentId, type ConversationId, MessageId } from "@bluechip/domain/Ids"
import { Caller, type UntrustedSource } from "@bluechip/domain/tools/Caller"
import { riskOf } from "@bluechip/domain/tools/Risk"
import { RESEARCH_TOOL } from "@bluechip/domain/tools/Toolkit"
import * as AgUi from "effect/ai/AgUi"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import { defaultIdGenerator, IdGenerator } from "effect/ai/IdGenerator"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Prompt from "effect/ai/Prompt"
import type * as Response from "effect/ai/Response"
import type * as Tool from "effect/ai/Tool"
import * as Arr from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { typeid } from "typeid-js"
import { type SlotKind, Slots } from "../../platform/slots/Slots.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import {
  AssistantToolCalls,
  AssistantTurns,
  count,
  LlmDuration,
  LlmErrors,
  modelErrorKind,
  record as recordMetric
} from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Agents } from "../agents/Agents.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { FeedbackInbox } from "../feedback/FeedbackInbox.ts"
import { ConversationMemory } from "../memory/ConversationMemory.ts"
import { Memories } from "../memory/Memories.ts"
import { MemoryExtractor } from "../memory/MemoryExtractor.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { AssistantModels } from "./AssistantModels.ts"
import { AssistantToolkit } from "./AssistantTools.ts"
import { Budgets } from "./Budgets.ts"
import { type CardInput, Cards } from "./Cards.ts"
import { Conversations } from "./Conversations.ts"
import { RunStops } from "./RunStops.ts"
import { Titles } from "./Titles.ts"
import { promptOf, research, storedParts, toolCards, usageOf } from "./Transcript.ts"

/** A user's turns at once, across every runner. */
const TURN_SLOTS: SlotKind = { name: "turns", max: 1, lasts: "10 minutes" }

/** How long a second turn waits for the first. */
const TURN_WAIT = "5 seconds"

/** The most model rounds one turn runs: each round may call tools, and the next reads their results. */
export const MAX_ROUNDS = 8

const BUDGET_SPENT = {
  day: "You've used today's assistant budget, so I'll stop here. It resets at midnight UTC; " +
    "everything else in bluechip still works.",
  month: "You've used this month's assistant budget, so I'll stop here. It resets on the first of the month, UTC; " +
    "everything else in bluechip still works."
} as const
const TOO_MANY_STEPS = "That took more steps than I'm allowed in one go. Tell me what to do next and I'll carry on."
const CANCELLED = "Stopped."
const INTERRUPTED = "The connection dropped, so I stopped here. Ask again and I'll carry on."
const UNAVAILABLE = "The assistant can't answer right now. Nothing was changed. Try again in a moment."
const UNAVAILABLE_LATER = "The assistant can't answer right now. What it already did is on the cards above. " +
  "Try again in a moment."

// Why a run stopped before its end: you pressed Stop, or the client went away mid-stream.
type Stopped = "cancelled" | "disconnected"

interface Run {
  readonly userId: string
  readonly conversationId: ConversationId
  readonly stopped: Deferred.Deferred<Stopped>
  /** Done once the run has stored everything it got to. */
  readonly done: Deferred.Deferred<void>
}

/**
 * The assistant's runs: one turn of a conversation, streamed as AG-UI events. The history comes from bluechip's
 * records (never from the client), the model rounds run with the toolkit for the user, every round is stored as it
 * ends, budgets stop the model, and a turn ends with what it learned (memories) and the cards waiting for the user.
 *
 * A turn runs apart from the response streaming it: when the client goes away mid-stream, the turn stops as if
 * cancelled and stores the round as far as it got, marked `interrupted`, so reloading the conversation shows it and the
 * next run continues from it.
 */
export class Assistant extends Context.Service<Assistant, {
  /**
   * Starts a turn: checks the thread is the user's and not busy, applies `resume` answers to cards, stores the user's
   * message and returns the run's events. `BadRequest` before anything is stored when the input can't run; a message
   * while bluechip has switched the assistant off is `Paused`, not stored. A run still storing a turn that was
   * stopped (cancelled, or its client gone) is waited for, not refused.
   */
  readonly run: (
    owner: Owner,
    input: AgUiSchema.RunAgentInput
  ) => Effect.Effect<Stream.Stream<AgUiSchema.Event>, HttpApiError.BadRequest | LimitReached | Paused>
  /** Stops a run of the user's, on whichever runner runs it: the round in progress is stored as far as it got. */
  readonly cancel: (owner: Owner, runId: string) => Effect.Effect<void, NotFound>
  /**
   * Deletes one of the user's conversations. A run going in it, on any runner, is stopped as if cancelled and waited
   * for while it stores what it got to, and no new run starts in it meanwhile.
   */
  readonly deleteConversation: (owner: Owner, conversationId: string) => Effect.Effect<void, NotFound>
}>()("@bluechip/server/Assistant") {
  static readonly layer = Layer.effect(
    Assistant,
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const slots = yield* Slots
      const cards = yield* Cards
      const memories = yield* Memories
      const budgets = yield* Budgets
      const entitlements = yield* Entitlements
      const switches = yield* Switches
      const agents = yield* Agents
      const models = yield* AssistantModels
      const extractor = yield* MemoryExtractor
      const conversationMemory = yield* ConversationMemory
      const titles = yield* Titles
      const toolkit = yield* AssistantToolkit
      const analytics = yield* Analytics
      const stops = yield* RunStops
      const accounts = yield* Accounts
      const inbox = yield* FeedbackInbox
      const money = (yield* ChainDeployment).network === "base" ? "real" as const : "paper" as const
      const runs = new Map<string, Run>()
      const deleting = new Set<ConversationId>()
      const scope = yield* Effect.scope

      const cardEvent = (toolCallId: string | null, card: Card): AgUiSchema.Event => ({
        type: "CUSTOM",
        name: CARD_EVENT,
        value: Schema.encodeSync(Schema.toCodecJson(CardEvent.fields.value))({ toolCallId, card })
      })

      const turn = (owner: Owner, context: {
        readonly input: AgUiSchema.RunAgentInput
        readonly conversationId: ConversationId
        readonly agentId: AgentId | null
        readonly userMessage: Message
        readonly userText: string
        readonly wantsTitle: boolean
        readonly surface: Surface
        /** The model chosen for this message, else the person's default; `null` for the plan's. */
        readonly model: AssistantModel | null
        readonly stopped: Deferred.Deferred<Stopped>
      }): Stream.Stream<AgUiSchema.Event> => {
        const { conversationId, input } = context
        const untrusted = Ref.makeUnsafe<UntrustedSource | null>(null)
        // Each tool call, once the round's stream has been read up to it: a tool's handler starts while the parts
        // before its call may still be on their way here, and a web search among them must count.
        const reached = new Map<string, Deferred.Deferred<void>>()
        const reach = (toolCallId: string) => {
          const known = reached.get(toolCallId)
          if (known !== undefined) return known
          const made = Deferred.makeUnsafe<void>()
          reached.set(toolCallId, made)
          return made
        }
        // The cards each tool call made in the round going on, by the call: a round stopped before a call's result
        // arrived still stores and shows them.
        const madeByTools = new Map<string, ReadonlyArray<Card>>()
        const caller = {
          id: owner.id,
          account: owner.account,
          conversationId,
          messageId: context.userMessage.id,
          // A chat platform's trades say so: the assistant in a chat is a channel.
          source: context.surface === "web" ? "assistant" as const : "channel" as const,
          untrustedBefore: (toolCallId: string | undefined) =>
            toolCallId === undefined ?
              Ref.get(untrusted) :
              Effect.andThen(Deferred.await(reach(toolCallId)), Ref.get(untrusted)),
          readUntrusted: (source: UntrustedSource) => Ref.update(untrusted, (first) => first ?? source),
          made: (toolCallId: string, made: ReadonlyArray<Card>) =>
            Effect.sync(() => void madeByTools.set(toolCallId, made))
        }
        const waiting: Array<Card> = []
        // The turn as LLM analytics tells it: one trace (the run), a generation per round, a span per tool call.
        const traceId = input.runId
        const traced = { rounds: 0, error: undefined as string | undefined, startedAt: 0 }
        // The turn's trace, told before its last event, so whoever reads the run's end finds it told.
        const endTrace = Effect.gen(function*() {
          yield* analytics.capture(owner.id, {
            _tag: "$ai_trace",
            $ai_trace_id: traceId,
            $ai_session_id: conversationId,
            $ai_span_name: context.surface,
            $ai_latency: ((yield* Clock.currentTimeMillis) - traced.startedAt) / 1000,
            $ai_is_error: traced.error !== undefined,
            $ai_error: traced.error,
            rounds: traced.rounds
          }, { id: traceId })
        })

        // A card the assistant makes itself, stored in its own message.
        const ownCards = Effect.fnUntraced(function*(inputs: ReadonlyArray<CardInput>) {
          const made: Array<Card> = []
          for (const card of inputs) made.push(yield* cards.create(owner, conversationId, card))
          if (made.length > 0) {
            yield* conversations.append(conversationId, {
              role: "assistant",
              parts: made.map((card) => ({ type: "card", toolCallId: null, card }))
            })
          }
          return made
        })

        const finished = (outcome: AgUiSchema.RunFinishedOutcome): AgUiSchema.Event => ({
          type: "RUN_FINISHED",
          threadId: input.threadId,
          runId: input.runId,
          outcome
        })

        // What the turn learned, then the cards still waiting for the user, as the run's outcome. The turn's messages
        // are indexed for recall (and the conversation summarised when it is due) either way.
        const finish = (learn: boolean) =>
          Stream.unwrap(Effect.gen(function*() {
            const kept = conversationMemory.afterTurn(owner, {
              conversationId,
              agentId: context.agentId,
              from: context.userMessage.id
            })
            const [learned] = learn ?
              yield* Effect.all([
                extractor.extract(owner, { userText: context.userText, messageId: context.userMessage.id }),
                context.wantsTitle ? titles.name(owner, conversationId, context.userText) : Effect.void,
                kept
              ], { concurrency: 3 }) :
              [[], yield* kept]

            const memoryCards = yield* ownCards(learned.map((memory) =>
              memory.confirmedAt === null ?
                { _tag: "Memory", action: "confirm", memory, status: "pending" } as const :
                { _tag: "Memory", action: "saved", memory, status: "applied" } as const
            ))
            waiting.push(...memoryCards.filter(isPending))

            const outcome: AgUiSchema.RunFinishedOutcome = Arr.isArrayNonEmpty(waiting) ?
              {
                type: "interrupt",
                interrupts: Arr.map(waiting, (card) => ({
                  id: card.id,
                  reason: "confirmation",
                  message: describeCard(card)
                }))
              } :
              { type: "success" }
            yield* endTrace
            return Stream.fromIterable([...memoryCards.map((card) => cardEvent(null, card)), finished(outcome)])
          }))

        const stop = (reason: "budget" | "rounds", message: string) =>
          Stream.unwrap(Effect.map(
            ownCards([{ _tag: "Error", reason, message }]),
            (made) => Stream.fromIterable(made.map((card) => cardEvent(null, card)))
          )).pipe(Stream.concat(finish(reason === "rounds")))

        const round = (step: number, prompt: Prompt.Prompt): Stream.Stream<AgUiSchema.Event> =>
          Stream.unwrap(Effect.gen(function*() {
            const spent = spentFor(yield* budgets.today(owner))
            if (spent !== null) {
              yield* count(AssistantTurns, { surface: context.surface, outcome: "budget_spent" })
              traced.error = "budget_spent"
              yield* analytics.capture(owner.id, { _tag: "assistant_error", kind: "budget_spent" }, {
                id: `${traceId}:budget`
              })
              return stop("budget", BUDGET_SPENT[spent])
            }
            const startedAt = yield* Clock.currentTimeMillis
            // The model chosen, within the plan's: Free's is the small one whatever was chosen.
            const plan = (yield* entitlements.resolve(owner.id)).entitlements["assistant.model"] as AssistantModel
            const tier = turnModel(plan, context.model)

            const parts: Array<Response.AnyPart> = []
            const shown = new Map<string, ReadonlyArray<Card>>()
            let failure: unknown = undefined
            madeByTools.clear()

            const events = models.converse(LanguageModel.streamText({ prompt, toolkit }), tier).pipe(
              Stream.provideService(Caller, caller),
              Stream.tap((part) =>
                Effect.andThen(
                  Effect.sync(() => {
                    parts.push(part)
                    for (const { card, toolCallId } of toolCards([part])) {
                      shown.set(toolCallId, [...(shown.get(toolCallId) ?? []), card])
                    }
                  }),
                  part.type !== "tool-call" ?
                    Effect.void :
                    part.name === RESEARCH_TOOL ?
                    caller.readUntrusted("webSearch") :
                    Deferred.succeed(reach(part.id), undefined)
                )
              ),
              Stream.interruptWhen(Deferred.await(context.stopped)),
              Stream.catch((error) => {
                failure = error
                return Stream.empty
              }),
              AgUi.fromStreamParts,
              Stream.provideService(IdGenerator, defaultIdGenerator),
              Stream.map((event): ReadonlyArray<AgUiSchema.Event> => {
                switch (event.type) {
                  case "TOOL_CALL_RESULT":
                    return [
                      event,
                      ...(shown.get(event.toolCallId) ?? []).map((card) => cardEvent(event.toolCallId, card))
                    ]
                  case "STEP_STARTED":
                  case "STEP_FINISHED":
                    return [{ ...event, stepName: `round-${step}` }]
                  default:
                    return [event]
                }
              }),
              Stream.flattenIterable
            )

            return events.pipe(Stream.concat(Stream.unwrap(Effect.gen(function*() {
              const stopped = (yield* Deferred.isDone(context.stopped)) ? yield* Deferred.await(context.stopped) : null
              const metadata = parts.find((part) => part.type === "response-metadata")
              const model = metadata?.type === "response-metadata" && metadata.modelId !== undefined ?
                metadata.modelId :
                models.modelOf(tier)
              const usage = usageOf(parts, prompt)
              const latencyMs = (yield* Clock.currentTimeMillis) - startedAt
              const spanId = `${traceId}:round-${step}`
              const stopReason = parts.find((part) => part.type === "finish")
              const errorKind = failure === undefined ? undefined : modelErrorKind(failure)
              // Every round counts, cut off or not: what a round stopped before its end used is estimated (`usageOf`),
              // so stopping a turn early never makes it free.
              const generation = {
                $ai_trace_id: traceId,
                $ai_span_id: spanId,
                $ai_parent_id: traceId,
                $ai_session_id: conversationId,
                $ai_stop_reason: stopReason?.type === "finish" ? stopReason.reason : stopped ?? undefined,
                $ai_is_error: errorKind !== undefined,
                $ai_error: errorKind,
                $ai_tools: parts.flatMap((part) => part.type === "tool-call" ? [part.name] : []),
                surface: context.surface,
                agent_id: context.agentId ?? undefined,
                $ai_input: [{ role: "user", content: context.userText }],
                $ai_output_choices: [{
                  role: "assistant",
                  content: parts.flatMap((part) => part.type === "text-delta" ? [part.delta] : []).join("")
                }],
                latencyMs
              }
              traced.rounds = step
              yield* budgets.record(owner, model, usage, "chat", generation)
              const llm = { model, feature: "chat" }
              yield* recordMetric(LlmDuration, latencyMs, {
                ...llm,
                outcome: failure === undefined ? "ok" : "error"
              })
              // bluechip's own reports: a turn the model couldn't finish, and a tool call that failed with anything
              // but a problem its tool words for the model (parameters that didn't decode, a defect), once an hour each.
              const hour = DateTime.formatIso(yield* DateTime.now).slice(0, 13)
              const reportFailure = (key: string, text: string, about: FeedbackAbout, error: string) =>
                inbox.report(owner.id, {
                  source: "automatic",
                  kind: "broken",
                  text,
                  expected: null,
                  about: { conversationId, ...about },
                  surface: context.surface,
                  context: { model, error: error.slice(0, 500) },
                  dedupeKey: `automatic:${owner.id}:${key}:${hour}`
                }).pipe(Effect.catchCause((cause) => Effect.logWarning("Feedback: a failure wasn't reported", cause)))
              if (errorKind !== undefined) {
                traced.error = errorKind
                yield* count(LlmErrors, { ...llm, kind: errorKind })
                yield* analytics.capture(owner.id, { _tag: "assistant_error", kind: "model_error" }, { id: spanId })
                yield* reportFailure(
                  `turn:${errorKind}`,
                  `A turn ended with a model error (${errorKind}).`,
                  {},
                  errorKind
                )
              }
              for (const part of parts) {
                if (part.type !== "tool-result" || part.providerExecuted === true) continue
                if (part.isFailure && !Predicate.isTagged(part.result, "ToolProblem")) {
                  yield* reportFailure(
                    `tool:${part.name}`,
                    `${part.name} failed unexpectedly.`,
                    { tool: part.name, toolCallId: part.id },
                    JSON.stringify(part.result) ?? "no result"
                  )
                }
                const tool = (AssistantToolkit.tools as Record<string, Tool.Any | undefined>)[part.name]
                const risk = tool === undefined ? "none" : riskOf(tool) ?? "none"
                const outcome = part.isFailure ? "error" : "ok"
                yield* count(AssistantToolCalls, { tool: part.name, risk, outcome })
                yield* analytics.capture(owner.id, {
                  _tag: "tool_called",
                  tool: part.name,
                  risk,
                  outcome,
                  conversation_id: conversationId
                }, { id: part.id })
                yield* analytics.capture(owner.id, {
                  _tag: "$ai_span",
                  $ai_trace_id: traceId,
                  $ai_span_id: part.id,
                  $ai_parent_id: spanId,
                  $ai_session_id: conversationId,
                  $ai_span_name: part.name,
                  $ai_is_error: part.isFailure,
                  risk
                }, { id: part.id })
              }

              // A tool cut off by a stop after it made its cards (a trade's): its result never arrived, but its cards
              // are stored and shown, with their call, like any tool's.
              const answered = new Set(parts.flatMap((part) => part.type === "tool-result" ? [part.id] : []))
              const fromTools = [
                ...toolCards(parts),
                ...[...madeByTools].flatMap(([toolCallId, made]) =>
                  answered.has(toolCallId) ? [] : made.map((card) => ({ toolCallId, card }))
                )
              ]
              const unanswered = fromTools.filter(({ toolCallId }) => !answered.has(toolCallId))
              // A later round only starts after tools ran, so nothing was changed only if this first round ran none.
              const unchanged = step === 1 && !parts.some((part) => part.type === "tool-result")
              const unavailable = unchanged ? UNAVAILABLE : UNAVAILABLE_LATER
              const searched = research(parts)
              const extras = yield* Effect.forEach(
                [
                  ...(searched === undefined ? [] : [{ _tag: "Research", ...searched } as const]),
                  ...(stopped === "cancelled"
                    ? [{ _tag: "Error", reason: "cancelled", message: CANCELLED } as const]
                    : []),
                  ...(stopped === "disconnected" ?
                    [{ _tag: "Error", reason: "interrupted", message: INTERRUPTED } as const] :
                    []),
                  ...(failure === undefined ? [] : [
                    {
                      _tag: "Error",
                      reason: "unavailable",
                      message: unavailable
                    } as const
                  ])
                ],
                (card) => cards.create(owner, conversationId, card)
              )
              const stored: Array<MessagePart> = [
                ...storedParts(parts),
                ...fromTools.map(({ card, toolCallId }) => ({ type: "card" as const, toolCallId, card })),
                ...extras.map((card) => ({ type: "card" as const, toolCallId: null, card })),
                ...(failure === undefined ? [] : [{ type: "error" as const, message: unavailable }])
              ]
              if (stored.length > 0) {
                yield* conversations.append(conversationId, {
                  role: "assistant",
                  parts: stored,
                  model,
                  usage: {
                    inputTokens: usage.inputTokens,
                    outputTokens: usage.outputTokens,
                    cacheReadTokens: usage.cacheReadTokens
                  }
                })
              }
              waiting.push(...fromTools.map(({ card }) => card).filter(isPending))
              const extraEvents = [
                ...unanswered.map(({ card, toolCallId }) => cardEvent(toolCallId, card)),
                ...extras.map((card) => cardEvent(null, card))
              ]

              if (failure !== undefined) {
                yield* count(AssistantTurns, { surface: context.surface, outcome: "error" })
                yield* Effect.logWarning("The assistant's model failed", failure)
                yield* endTrace
                return Stream.fromIterable<AgUiSchema.Event>([
                  ...extraEvents,
                  { type: "RUN_ERROR", message: unavailable, code: "model" }
                ])
              }
              if (stopped !== null) {
                traced.error = stopped
                yield* endTrace
                return Stream.fromIterable([...extraEvents, finished({ type: "cancelled" })])
              }

              const finish = parts.find((part) => part.type === "finish")
              const usedTools = parts.some((part) => part.type === "tool-result" && part.providerExecuted !== true)
              const goesOn = finish?.type === "finish" &&
                (finish.reason === "pause" || (finish.reason === "tool-calls" && usedTools))
              const next: Stream.Stream<AgUiSchema.Event> = !goesOn ?
                finishTurn() :
                step >= MAX_ROUNDS ?
                stop("rounds", TOO_MANY_STEPS) :
                round(step + 1, Prompt.concat(prompt, Prompt.fromResponseParts(parts)))
              return Stream.fromIterable(extraEvents).pipe(Stream.concat(next))
            }))))
          }))

        const finishTurn = () =>
          Stream.unwrap(
            Effect.as(count(AssistantTurns, { surface: context.surface, outcome: "answered" }), finish(true))
          )

        return Stream.unwrap(Effect.gen(function*() {
          const [thread, contexts, owned, remembered, summary] = yield* Effect.all([
            conversations.thread(owner, conversationId).pipe(Effect.orDie),
            conversations.contexts(conversationId),
            agents.list(owner),
            memories.forPrompt(owner, {
              text: context.userText,
              agentId: context.agentId,
              conversationId,
              messageId: context.userMessage.id
            }),
            conversationMemory.summary(conversationId)
          ], { concurrency: 5 })
          traced.startedAt = yield* Clock.currentTimeMillis
          yield* analytics.capture(owner.id, {
            _tag: "message_sent",
            surface: context.surface,
            conversation_id: conversationId,
            turn_index: thread.messages.filter((message) => message.role === "user").length
          }, { id: context.userMessage.id })
          const focus = owned.find((agent) => agent.id === thread.conversation.agentId) ?? null
          // A summarised conversation sends only the messages after its summary.
          const after = summary === undefined ?
            -1 :
            thread.messages.findIndex((message) => message.id === summary.throughMessageId)
          const sent = thread.messages.slice(after + 1)
          // What the prompt carries from outside bluechip: pages an earlier web search read, or agents' journals.
          const searched = sent.some((message) =>
            message.parts.some((part) => part.type === "toolResult" && part.name === RESEARCH_TOOL)
          )
          const journaled = remembered.recalled.some((hit) => hit.kind === "journal")
          if (searched || journaled) yield* Ref.set(untrusted, searched ? "webSearch" : "journal")
          const system = systemPrompt({
            surface: context.surface,
            money,
            today: DateTime.formatIsoDateUtc(yield* DateTime.now),
            agents: owned,
            memories: remembered.memories,
            recalled: remembered.recalled,
            summary: summary?.text ?? null,
            cards: sent.flatMap((message) =>
              message.parts.flatMap((part) => part.type === "card" && part.toolCallId !== null ? [part.card] : [])
            ),
            focus
          })
          // The turn's context is kept with its message: later turns give it again as it was.
          yield* conversations.setContext(context.userMessage.id, system.context)
          const prompt = Prompt.concat(
            // The instructions are the same for every user and surface, so the cache keeps them (with the tools) across
            // turns, users, the web and chats; the surface's part follows the breakpoint. The history after them only
            // grows (each turn's context follows its message, as a system message), so earlier turns' thinking stays
            // valid and the history's cache (the request's last breakpoint) carries over to the next turn; only a new
            // summary changes what comes first. Its breakpoint lasts as long as the request's (an hour): Anthropic refuses
            // a longer one after a shorter one.
            Prompt.make([
              {
                role: "system",
                content: system.instructions,
                options: { anthropic: { cacheControl: { type: "ephemeral", ttl: "1h" } } }
              },
              { role: "system", content: system.surface },
              ...(system.earlier === null ? [] : [{ role: "system" as const, content: system.earlier }])
            ]),
            promptOf(sent, {
              contexts: new Map([...contexts, [context.userMessage.id, system.context]]),
              thinkingAfter: summary?.updatedAt
            })
          )
          return round(1, prompt)
        })).pipe(
          Stream.withSpan("Assistant.turn", {
            attributes: {
              "gen_ai.operation.name": "chat",
              "gen_ai.conversation.id": conversationId,
              "gen_ai.request.model": models.conversationModel,
              "conversation.id": conversationId,
              "user.id": owner.id,
              "assistant.surface": context.surface
            }
          })
        )
      }

      const run = Effect.fn("Assistant.run")(function*(owner: Owner, input: AgUiSchema.RunAgentInput) {
        const conversation = yield* conversations.owned(owner, input.threadId).pipe(
          Effect.mapError(() => new HttpApiError.BadRequest({}))
        )
        if (runs.has(input.runId) || deleting.has(conversation.id) || (yield* stops.isClosing(conversation.id))) {
          return yield* new HttpApiError.BadRequest({})
        }
        const active = [...runs.values()].find((other) => other.conversationId === conversation.id)
        if (active !== undefined) {
          // A reconnect right after the client dropped finds the cut-off turn still storing: wait for it.
          if (!(yield* Deferred.isDone(active.stopped))) return yield* new HttpApiError.BadRequest({})
          yield* Deferred.await(active.done)
          if ([...runs.values()].some((other) => other.conversationId === conversation.id)) {
            return yield* new HttpApiError.BadRequest({})
          }
        }

        const last = input.messages.at(-1)
        const userText = last?.role !== "user" ?
          "" :
          (typeof last.content === "string" ?
            last.content :
            last.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")).trim()
        if (userText.length > MAX_MESSAGE_LENGTH) return yield* new HttpApiError.BadRequest({})
        if (userText.length === 0 && (input.resume ?? []).length === 0) return yield* new HttpApiError.BadRequest({})

        for (const entry of input.resume ?? []) {
          yield* (entry.status === "resolved" ? cards.confirm : cards.dismiss)(owner, entry.interruptId).pipe(
            // Answered already (another tab, or the confirm endpoint): nothing left to do.
            Effect.catchTag("Conflict", () => Effect.void),
            Effect.mapError(() => new HttpApiError.BadRequest({}))
          )
        }
        if (userText.length === 0) return Stream.empty
        yield* switches.require("assistant")

        // One turn of a user's at once, across every runner: a second waits briefly for the first, then is refused
        // before anything is stored. The slot is held until the turn has stored everything.
        const done = yield* Deferred.make<void>()
        const holding = yield* Deferred.make<boolean>()
        yield* slots.tryWithin(
          TURN_SLOTS,
          owner.id,
          Effect.andThen(Deferred.succeed(holding, true), Deferred.await(done)),
          TURN_WAIT
        )
          .pipe(
            Effect.tap((held) => Option.isNone(held) ? Deferred.succeed(holding, false) : Effect.void),
            Effect.forkIn(scope)
          )
        if (!(yield* Deferred.await(holding))) return yield* new HttpApiError.BadRequest({})
        // The model asked for with the message (the web's picker), else the person's default.
        const asked = Schema.decodeUnknownOption(Schema.Struct({ model: AssistantModel }))(input.forwardedProps)
        const model = Option.isSome(asked) ? asked.value.model : (yield* accounts.me(owner.id)).user.assistantModel

        // The message's id is made here, never the client's run id, which a client could send again.
        const messageId = MessageId.make(typeid("message").toString())

        const userMessage = yield* conversations.append(conversation.id, {
          id: messageId,
          role: "user",
          parts: [{ type: "text", text: userText }]
        }).pipe(Effect.onError(() => Deferred.succeed(done, undefined)))
        const stopped = yield* Deferred.make<Stopped>()
        runs.set(input.runId, { userId: owner.id, conversationId: conversation.id, stopped, done })
        yield* stops.started({
          runId: input.runId,
          userId: owner.id,
          conversationId: conversation.id,
          stop: Effect.asVoid(Deferred.succeed(stopped, "cancelled"))
        })

        // The turn feeds a queue the response reads, so a client that goes away stops the turn instead of
        // interrupting it halfway through storing a round.
        const events = yield* Queue.unbounded<AgUiSchema.Event, Cause.Done>()
        yield* turn(owner, {
          input,
          conversationId: conversation.id,
          agentId: conversation.agentId,
          userMessage,
          userText,
          wantsTitle: conversation.title === null,
          surface: conversation.surface,
          model,
          stopped
        }).pipe(
          Stream.runIntoQueue(events),
          Effect.ensuring(
            Effect.sync(() => runs.delete(input.runId)).pipe(
              Effect.andThen(stops.ended(input.runId)),
              Effect.andThen(Deferred.succeed(done, undefined))
            )
          ),
          Effect.forkIn(scope)
        )
        return Stream.fromQueue(events).pipe(Stream.ensuring(Deferred.succeed(stopped, "disconnected")))
      })

      // The run may be going on another runner: the stop reaches it through Valkey.
      const cancel = Effect.fn("Assistant.cancel")(function*(owner: Owner, runId: string) {
        if (!(yield* stops.stop(owner.id, runId))) return yield* new NotFound({ resource: "run", id: runId })
      })

      const deleteConversation = Effect.fn("Assistant.deleteConversation")(
        function*(owner: Owner, conversationId: string) {
          const conversation = yield* conversations.owned(owner, conversationId)
          deleting.add(conversation.id)

          yield* Effect.gen(function*() {
            // This runner's runs in it are waited for to the end; another runner's, through `RunStops`.
            for (const active of runs.values()) {
              if (active.conversationId !== conversation.id) continue
              yield* Deferred.succeed(active.stopped, "cancelled")
              yield* Deferred.await(active.done)
            }
            yield* stops.closing(conversation.id, conversations.remove(owner, conversation.id))
          }).pipe(Effect.ensuring(Effect.sync(() => deleting.delete(conversation.id))))
        }
      )

      return Assistant.of({ run, cancel, deleteConversation })
    })
  ).pipe(Layer.provide(RunStops.layer))
}
