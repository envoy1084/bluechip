import { Conflict, Forbidden, InvalidRequest } from "@bluechip/domain/Errors"
import type { Feedback } from "@bluechip/domain/feedback/Feedback"
import type { UserId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { FeedbackInbox } from "../../src/modules/feedback/FeedbackInbox.ts"
import { RecordedModel } from "../utils/RecordedModel.ts"
import { TestAssistant } from "../utils/TestAssistant.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

const recorded = RecordedModel.layer

layer(
  Layer.mergeAll(TestUsers.layer, TestAssistant.layer, recorded).pipe(
    Layer.provideMerge(TestServer("cluster_e2e_feedback", { models: recorded }))
  ),
  { excludeTestServices: true, timeout: "60 seconds" }
)("feedback", (it) => {
  // Everyone's feedback, as an admin reads it, narrowed to one user's: test servers share the database.
  const feedbackOf = Effect.fnUntraced(function*(userId: UserId) {
    const admin = yield* (yield* TestUsers).admin("support")
    const page = yield* admin.client.admin.feedback({ query: { pageSize: 100 } })
    return page.items.filter((item) => item.userId === userId)
  })

  const what = (feedback: Feedback) => [feedback.source, feedback.kind, feedback.text, feedback.surface]

  describe("POST /api/feedback", () => {
    it.effect("a report from a page: stored with the page, for bluechip's team", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const given = yield* user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "wrong",
            rating: null,
            text: "The chart shows yesterday's price.",
            about: {},
            path: "/stocks/NVDA"
          }
        })
        const read = yield* feedbackOf(user.id)

        assert.deepStrictEqual(
          [what(given), given.path, given.status, read.map((item) => item.id)],
          [["user", "wrong", "The chart shows yesterday's price.", "web"], "/stocks/NVDA", "new", [given.id]]
        )
      }))

    it.effect("the same request id twice: one feedback", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const payload = {
          requestId: crypto.randomUUID() as never,
          kind: "idea" as const,
          rating: null,
          text: "Let me sort agents by profit.",
          about: {},
          path: null
        }

        const first = yield* user.client.feedback.give({ payload })
        const second = yield* user.client.feedback.give({ payload })

        assert.deepStrictEqual([second.id, (yield* feedbackOf(user.id)).length], [first.id, 1])
      }))

    it.effect("a thumbs-up without words: stored", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const given = yield* user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "praise",
            rating: "up",
            text: null,
            about: {},
            path: null
          }
        })

        assert.deepStrictEqual([given.kind, given.rating, given.text], ["praise", "up", null])
      }))

    it.effect("400: a report without words", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "broken",
            rating: null,
            text: null,
            about: {},
            path: null
          }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new InvalidRequest({ field: "text", problem: "missing" }))
      }))

    it.effect("409: past 50 in a day", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const give = user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "idea",
            rating: null,
            text: "More.",
            about: {},
            path: null
          }
        })
        yield* Effect.forEach(Array.from({ length: 50 }), () =>
          user.client.feedback.give({
            payload: {
              requestId: crypto.randomUUID() as never,
              kind: "idea",
              rating: null,
              text: "More.",
              about: {},
              path: null
            }
          }), { discard: true })

        const refused = yield* give.pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Conflict({ reason: "tooMuchFeedback" }))
      }))
  })

  describe("FeedbackInbox.give from a chat (/feedback)", () => {
    it.effect("the same chat message twice: one feedback, from Telegram", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const inbox = yield* FeedbackInbox
        const give = (requestId: string) =>
          inbox.give(
            user.id,
            {
              requestId: requestId as never,
              kind: "other",
              rating: null,
              text: "The bot is slow.",
              about: {},
              path: null
            },
            { surface: "telegram", replaySession: null, repeatOf: "telegram:update-7" }
          )

        const first = yield* give(crypto.randomUUID())
        const second = yield* give(crypto.randomUUID())

        assert.deepStrictEqual([second.id, first.surface, (yield* feedbackOf(user.id)).length], [
          first.id,
          "telegram",
          1
        ])
      }))
  })

  describe("POST /api/admin/feedback/:id/status", () => {
    it.effect("an admin marks it resolved", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const admin = yield* (yield* TestUsers).admin("admin")
        const given = yield* user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "confusing",
            rating: null,
            text: "Gas?",
            about: {},
            path: null
          }
        })

        const resolved = yield* admin.client.admin.setFeedbackStatus({
          params: { id: given.id },
          payload: { status: "resolved" }
        })

        assert.strictEqual(resolved.status, "resolved")
      }))

    it.effect("403: support may only look", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const support = yield* (yield* TestUsers).admin("support")
        const given = yield* user.client.feedback.give({
          payload: {
            requestId: crypto.randomUUID() as never,
            kind: "confusing",
            rating: null,
            text: "Gas?",
            about: {},
            path: null
          }
        })

        const refused = yield* support.client.admin.setFeedbackStatus({
          params: { id: given.id },
          payload: { status: "resolved" }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new Forbidden())
      }))
  })

  describe("POST /api/assistant/run: reportProblem and bluechip's own reports", () => {
    it.effect("reportProblem: the assistant's report, about its conversation", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        yield* (yield* RecordedModel).record({
          to: "Why can't I see my journal?",
          rounds: [
            [{
              call: "reportProblem",
              params: {
                kind: "missing",
                what: "The user wants a journal for their own trades; no tool reads one.",
                expected: null,
                tool: null,
                intentId: null,
                agentId: null
              }
            }],
            [{ text: "Only agents keep a journal for now." }]
          ]
        })
        const conversation = yield* (yield* TestAssistant).start(user)

        yield* (yield* TestAssistant).ask(user, conversation.id, "Why can't I see my journal?")
        const [report] = yield* feedbackOf(user.id)

        assert.deepStrictEqual(
          [what(report!), report!.about.conversationId],
          [
            ["assistant", "missing", "The user wants a journal for their own trades; no tool reads one.", "web"],
            conversation.id
          ]
        )
      }))

    it.effect("a tool called with parameters it can't take: bluechip's own report, once", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make
        const bad = { call: "getAgent", params: { agentId: "agent_01jd8v4t5m6n7a8q9r0s1t2v3w", show: "everything" } }
        yield* (yield* RecordedModel).record({
          to: "Show me everything about my agent",
          rounds: [[bad, { ...bad }], [{ text: "I couldn't read it." }]]
        })
        const conversation = yield* (yield* TestAssistant).start(user)

        yield* (yield* TestAssistant).ask(user, conversation.id, "Show me everything about my agent")
        const reports = yield* feedbackOf(user.id)

        assert.deepStrictEqual(reports.map((report) => [what(report), report.about.tool]), [
          [["automatic", "broken", "getAgent failed unexpectedly.", "web"], "getAgent"]
        ])
      }))
  })
})
