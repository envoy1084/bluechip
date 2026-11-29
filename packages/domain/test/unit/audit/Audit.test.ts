import { canonical, chainHash, firstBreak, GENESIS_HASH } from "@bluechip/domain/audit/Audit"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { createHash } from "node:crypto"

const entry = {
  id: "audit_01kb0p4s1qe4dt0fxg0n4w7z9r",
  at: DateTime.makeUnsafe("2026-11-30T12:00:00Z"),
  userId: "user_01kb0p4s1qe4dt0fxg0n4w7z9r",
  actor: "user",
  actorId: null,
  via: "web",
  action: "agent.pause",
  target: { type: "agent", id: "agent_01kb0p4s1qe4dt0fxg0n4w7z9r" },
  outcome: "allowed",
  reason: null,
  requestId: "req-1",
  traceId: null,
  client: { userAgent: "Safari", ipHash: "abc" },
  summary: "Paused Momentum",
  changes: { paused: { before: false, after: true } }
} as never

const expected =
  "{\"action\":\"agent.pause\",\"actor\":\"user\",\"actorId\":null,\"at\":\"2026-11-30T12:00:00.000Z\"," +
  "\"changes\":{\"paused\":{\"after\":true,\"before\":false}},\"client\":{\"ipHash\":\"abc\",\"userAgent\":\"Safari\"}," +
  "\"id\":\"audit_01kb0p4s1qe4dt0fxg0n4w7z9r\",\"outcome\":\"allowed\",\"reason\":null,\"requestId\":\"req-1\"," +
  "\"summary\":\"Paused Momentum\",\"target\":{\"id\":\"agent_01kb0p4s1qe4dt0fxg0n4w7z9r\",\"type\":\"agent\"}," +
  "\"traceId\":null,\"userId\":\"user_01kb0p4s1qe4dt0fxg0n4w7z9r\",\"via\":\"web\"}"

// Node's own SHA-256, independent of the Web Crypto `chainHash` uses.
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")

const chained = Effect.fnUntraced(function*(entries: ReadonlyArray<object>) {
  let prevHash = GENESIS_HASH
  const out = []
  for (const unchained of entries) {
    const hash = yield* chainHash(prevHash, unchained as never)
    out.push({ ...unchained, prevHash, hash })
    prevHash = hash
  }
  return out as never
})

describe("canonical", () => {
  it("is the entry's fields as JSON, keys in order at every level, times in ISO 8601", () => {
    assert.strictEqual(canonical(entry), expected)
  })
})

describe("chainHash", () => {
  it.effect("is SHA-256 of the previous hash and the canonical entry", () =>
    Effect.gen(function*() {
      assert.strictEqual(yield* chainHash(GENESIS_HASH, entry), sha256(`${GENESIS_HASH}${expected}`))
    }))
})

describe("firstBreak", () => {
  const three = [entry, { ...(entry as object), summary: "Resumed Momentum" }, {
    ...(entry as object),
    summary: "Paused again"
  }]

  it.effect("finds none in an untouched chain", () =>
    Effect.gen(function*() {
      assert.strictEqual(yield* firstBreak(yield* chained(three)), null)
    }))

  it.effect("finds an entry edited after it was written", () =>
    Effect.gen(function*() {
      const entries = (yield* chained(three)) as Array<Record<string, unknown>>
      entries[1] = { ...entries[1], summary: "Never paused" }

      assert.strictEqual(yield* firstBreak(entries as never), 1)
    }))

  it.effect("finds the entry after one deleted", () =>
    Effect.gen(function*() {
      const entries = (yield* chained(three)) as Array<Record<string, unknown>>

      assert.strictEqual(yield* firstBreak([entries[0], entries[2]] as never), 1)
    }))
})
