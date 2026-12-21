// Conversions between what the model streams, what bluechip stores, and what the model reads back: a stored
// conversation is the only history a run sends, so these decide what the model remembers of earlier turns.
import { estimatedUsage, type TokenUsage } from "@bluechip/domain/assistant/Budget"
import { Card, type Citation } from "@bluechip/domain/assistant/Card"
import type { Message, MessagePart } from "@bluechip/domain/assistant/Conversation"
import { RESEARCH_TOOL } from "@bluechip/domain/tools/Toolkit"
import * as Prompt from "effect/ai/Prompt"
import * as Response from "effect/ai/Response"
import * as DateTime from "effect/DateTime"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

const isCard = Schema.is(Card)

/**
 * A model round's parts as stored: its text, thinking (with the provider options that let it be sent back), tool
 * calls and their results. A round cut off (cancelled, the client gone, the model failing) keeps the text it was
 * writing as far as it got, but not unfinished thinking, which the provider only takes back with the signature sent
 * at its end. A call of bluechip's without a result is dropped too, since the model can't be shown a call that never
 * answered; one Anthropic runs (tool search, web search) is kept, since its result can arrive in the next round, when
 * the model asked for it beside one of bluechip's tools.
 */
export const storedParts = (parts: ReadonlyArray<Response.AnyPart>): ReadonlyArray<MessagePart> => {
  const open = new Set<string>()
  for (const part of parts) {
    if (part.type === "text-start") open.add(part.id)
    if (part.type === "text-end") open.delete(part.id)
  }
  const closed = [...parts, ...[...open].map((id) => Response.makePart("text-end", { id }))]

  const stored: Array<MessagePart> = []
  for (const message of Prompt.fromResponseParts(closed).content) {
    if (message.role !== "assistant" && message.role !== "tool") continue
    for (const part of message.content) {
      switch (part.type) {
        case "text":
          stored.push({ type: "text", text: part.text })
          break
        case "reasoning":
          stored.push({ type: "reasoning", text: part.text, options: part.options })
          break
        case "tool-call":
          stored.push({
            type: "toolCall",
            id: part.id,
            name: part.name,
            params: part.params,
            providerExecuted: part.providerExecuted
          })
          break
        case "tool-result":
          stored.push({
            type: "toolResult",
            id: part.id,
            name: part.name,
            result: part.result,
            isFailure: part.isFailure,
            providerExecuted: part.providerExecuted,
            modelOutput: part.modelOutput === undefined ? null : Prompt.toolModelOutputToText(part.modelOutput)
          })
          break
      }
    }
  }

  const answered = new Set(stored.flatMap((part) => part.type === "toolResult" ? [part.id] : []))
  return stored.filter((part) => part.type !== "toolCall" || part.providerExecuted || answered.has(part.id))
}

/** The cards a round's tool results carry, with the tool call that made each. */
export const toolCards = (
  parts: ReadonlyArray<Response.AnyPart>
): ReadonlyArray<{ readonly toolCallId: string; readonly card: Card }> =>
  parts.flatMap((part) => {
    if (part.type !== "tool-result" || part.isFailure || part.preliminary === true) return []
    const results: ReadonlyArray<unknown> = Array.isArray(part.result) ? part.result : [part.result]
    return results.filter(isCard).map((card) => ({ toolCallId: part.id as string, card }))
  })

/** What a round of web search read: the query and the pages cited, each once. `undefined` when it searched nothing. */
export const research = (
  parts: ReadonlyArray<Response.AnyPart>
): { readonly query: string; readonly citations: ReadonlyArray<Citation> } | undefined => {
  const search = parts.find((part) => part.type === "tool-call" && part.name === RESEARCH_TOOL)
  if (search === undefined || search.type !== "tool-call") return undefined

  const citations = new Map<string, Citation>()
  for (const part of parts) {
    if (part.type !== "source" || part.sourceType !== "url") continue
    const url = part.url.toString()
    const cited = part.metadata["anthropic"]
    const citedText = Predicate.hasProperty(cited, "citedText") && Predicate.isString(cited.citedText) ?
      cited.citedText :
      null
    const known = citations.get(url)
    if (known === undefined || (known.citedText === null && citedText !== null)) {
      citations.set(url, { url, title: part.title, citedText })
    }
  }
  const params = search.params
  const query = Predicate.hasProperty(params, "query") && Predicate.isString(params.query) ? params.query : ""
  return { query, citations: [...citations.values()] }
}

/** Tokens as budgets count them: input at full price, output, and cache reads and writes. */
export const tokenUsage = (usage: Response.Usage): TokenUsage => {
  const cacheReadTokens = usage.inputTokens.cacheRead ?? 0
  const cacheWriteTokens = usage.inputTokens.cacheWrite ?? 0
  return {
    inputTokens: usage.inputTokens.uncached ??
      Math.max(0, (usage.inputTokens.total ?? 0) - cacheReadTokens - cacheWriteTokens),
    outputTokens: usage.outputTokens.total ?? 0,
    cacheReadTokens,
    cacheWriteTokens
  }
}

/**
 * What a round used: its finish part's tokens; for a round the provider started but that was cut off before it
 * finished (stopped, the client gone, failing mid-answer), an estimate from `prompt` and what arrived; nothing for a
 * round the provider never started.
 */
export const usageOf = (parts: ReadonlyArray<Response.AnyPart>, prompt: Prompt.Prompt): TokenUsage => {
  const finish = parts.find((part) => part.type === "finish")
  if (finish?.type === "finish") return tokenUsage(finish.usage)
  if (!parts.some((part) => part.type === "response-metadata")) {
    return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  }

  let receivedCharacters = 0
  for (const part of parts) {
    if (part.type === "text-delta" || part.type === "reasoning-delta") receivedCharacters += part.delta.length
    if (part.type === "tool-call") receivedCharacters += JSON.stringify(part.params).length
  }
  return estimatedUsage({ sentCharacters: JSON.stringify(prompt.content).length, receivedCharacters })
}

/**
 * A stored conversation as the model reads it, append-only: every earlier turn exactly as the model was first given
 * it, so the thinking that followed stays valid (the provider binds each thinking block to everything before it) and
 * the prompt cache keeps the history. A user message is followed by the context its turn gave the model (`contexts`,
 * by message id), as a system message; tool results are the words the model was first given (what the user did with
 * a card later is in a later turn's context). Thinking is sent back with its signature, except thinking written at
 * or before `thinkingAfter` (the summary the prompt now starts with was written after it). Cards and errors are the
 * user's view and are left out. A tool call is sent only with its result and a result only after its call, wherever
 * each was stored: the provider refuses either alone, and rounds stored before calls Anthropic runs were kept
 * unanswered hold their results only.
 */
export const promptOf = (
  messages: ReadonlyArray<Message>,
  options: {
    readonly contexts?: ReadonlyMap<string, string> | undefined
    readonly thinkingAfter?: DateTime.Utc | undefined
  } = {}
): Prompt.Prompt => {
  const encoded: Array<Prompt.MessageEncoded> = []
  const answered = new Set<string>()
  for (const message of messages) {
    for (const part of message.parts) if (part.type === "toolResult") answered.add(part.id)
  }
  const called = new Set<string>()

  for (const message of messages) {
    if (message.role === "user") {
      const text = message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")
      if (text.length === 0) continue
      encoded.push({ role: "user", content: text })
      const context = options.contexts?.get(message.id)
      if (context !== undefined) encoded.push({ role: "system", content: context })
      continue
    }

    const thinks = options.thinkingAfter === undefined ||
      DateTime.isGreaterThan(message.createdAt, options.thinkingAfter)
    const assistant: Array<Prompt.AssistantMessagePartEncoded> = []
    const results: Array<Prompt.ToolResultPartEncoded> = []
    for (const part of message.parts) {
      switch (part.type) {
        case "text":
          assistant.push({ type: "text", text: part.text })
          break
        case "reasoning":
          if (thinks) {
            assistant.push({
              type: "reasoning",
              text: part.text,
              options: part.options as Prompt.ReasoningPartEncoded["options"]
            })
          }
          break
        case "toolCall":
          if (!answered.has(part.id)) break
          called.add(part.id)
          assistant.push({
            type: "tool-call",
            id: part.id,
            name: part.name,
            params: part.params,
            providerExecuted: part.providerExecuted
          })
          break
        case "toolResult": {
          if (!called.has(part.id)) break
          const result: Prompt.ToolResultPartEncoded = {
            type: "tool-result",
            id: part.id,
            name: part.name,
            result: part.result,
            isFailure: part.isFailure,
            providerExecuted: part.providerExecuted,
            ...(part.modelOutput === null ? {} : { modelOutput: [{ type: "text", text: part.modelOutput }] })
          }
          if (part.providerExecuted) assistant.push(result)
          else results.push(result)
          break
        }
      }
    }
    if (assistant.length > 0) encoded.push({ role: "assistant", content: assistant })
    if (results.length > 0) encoded.push({ role: "tool", content: results })
  }
  return Prompt.make(encoded)
}
