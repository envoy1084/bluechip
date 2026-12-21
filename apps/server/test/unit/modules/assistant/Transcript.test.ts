import { Message, type MessagePart } from "@bluechip/domain/assistant/Conversation"
import { assert, describe, it } from "@effect/vitest"
import * as Response from "effect/ai/Response"
import * as DateTime from "effect/DateTime"
import { promptOf, storedParts } from "../../../../src/modules/assistant/Transcript.ts"

const at = DateTime.makeUnsafe("2026-12-20T13:45:00Z")

const assistant = (parts: ReadonlyArray<MessagePart>) =>
  new Message({
    id: "message_01ma9v5ks3egxa111ksnwx7ed7" as never,
    role: "assistant",
    parts,
    model: "m",
    createdAt: at
  })

const search = { name: "AnthropicToolSearchBM25", providerExecuted: true } as const
const searchCall = { type: "toolCall", id: "srvtoolu_1", params: { query: "agent" }, ...search } as const
const searchResult = {
  type: "toolResult",
  id: "srvtoolu_1",
  result: [],
  isFailure: false,
  modelOutput: null,
  ...search
} as const
const portfolioCall = {
  type: "toolCall",
  id: "toolu_1",
  name: "getPortfolio",
  params: {},
  providerExecuted: false
} as const
const portfolioResult = {
  type: "toolResult",
  id: "toolu_1",
  name: "getPortfolio",
  result: "cash",
  isFailure: false,
  providerExecuted: false,
  modelOutput: null
} as const

// Each message of a prompt as its role and its parts' types and ids.
const shape = (messages: ReadonlyArray<Message>) =>
  promptOf(messages).content.map((message) =>
    `${message.role}: ${
      typeof message.content === "string" ?
        "text" :
        message.content.map((part) => "id" in part ? `${part.type} ${part.id}` : part.type).join(", ")
    }`
  )

describe("storedParts", () => {
  it("keeps a call Anthropic runs whose result comes in the next round", () => {
    const parts = [
      Response.makePart("tool-call", { id: "srvtoolu_1", name: search.name, params: {}, providerExecuted: true }),
      Response.makePart("tool-call", { id: "toolu_1", name: "getPortfolio", params: {}, providerExecuted: false }),
      Response.makePart("tool-call", { id: "toolu_2", name: "listAgents", params: {}, providerExecuted: false })
    ] as ReadonlyArray<Response.AnyPart>

    assert.deepStrictEqual(storedParts(parts).map((part) => "id" in part ? part.id : part.type), ["srvtoolu_1"])
  })
})

describe("promptOf", () => {
  it("a call Anthropic ran with its result in the next round: both sent", () => {
    const messages = [
      assistant([searchCall, portfolioCall, portfolioResult]),
      assistant([searchResult, { type: "text", text: "Done." }])
    ]

    assert.deepStrictEqual(shape(messages), [
      "assistant: tool-call srvtoolu_1, tool-call toolu_1",
      "tool: tool-result toolu_1",
      "assistant: tool-result srvtoolu_1, text"
    ])
  })

  it("a result stored without its call: left out", () => {
    const messages = [
      assistant([portfolioCall, portfolioResult]),
      assistant([searchResult, { type: "text", text: "Done." }])
    ]

    assert.deepStrictEqual(shape(messages), [
      "assistant: tool-call toolu_1",
      "tool: tool-result toolu_1",
      "assistant: text"
    ])
  })

  it("a call never answered: left out", () => {
    assert.deepStrictEqual(shape([assistant([searchCall, { type: "text", text: "Stopped." }])]), ["assistant: text"])
  })
})
