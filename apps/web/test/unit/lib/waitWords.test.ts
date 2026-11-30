import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { retryText, waitNote, waitSentence } from "../../../src/lib/waitWords.ts"

const now = new Date("2026-11-30T10:00:00Z")

describe("retryText", () => {
  it.each(
    [
      { name: "later today, by its time", until: "2026-11-30T14:30:00Z", timeZone: "UTC", expected: "14:30" },
      {
        name: "in the viewer's zone",
        until: "2026-11-30T14:30:00Z",
        timeZone: "Asia/Kolkata",
        expected: "20:00"
      },
      {
        name: "tomorrow, with its day",
        until: "2026-12-01T00:01:00Z",
        timeZone: "UTC",
        expected: "Tue 1 Dec, 00:01"
      },
      {
        name: "tomorrow in the viewer's zone though today in UTC",
        until: "2026-11-30T20:00:00Z",
        timeZone: "Asia/Kolkata",
        expected: "Tue 1 Dec, 01:30"
      }
    ] as const
  )("$name", ({ expected, timeZone, until }) => {
    assert.strictEqual(retryText(DateTime.makeUnsafe(until), now, timeZone), expected)
  })
})

describe("waitNote", () => {
  const until = DateTime.makeUnsafe("2026-11-30T14:30:00Z")

  it.each(
    [
      {
        reason: "pricesPaused",
        expected: {
          reason: "prices",
          detail: "Prices are paused, and this agent doesn't trade on them.",
          retryAt: "14:30"
        }
      },
      {
        reason: "pricesStale",
        expected: { reason: "prices", detail: "Chainlink's price is too old to trade on.", retryAt: "14:30" }
      },
      {
        reason: "noGas",
        expected: { reason: "gas", detail: "Your account needs a little ETH for gas.", retryAt: "14:30" }
      },
      { reason: "gasPrice", expected: { reason: "gas", retryAt: "14:30" } },
      {
        reason: "gasSpent",
        expected: { reason: "limit", detail: "This agent has used today's gas budget.", retryAt: "14:30" }
      },
      { reason: "dayEnding", expected: { reason: "dayEnding", retryAt: "14:30" } },
      { reason: "unavailable", expected: { reason: "chain", retryAt: "14:30" } },
      { reason: "cash", expected: { reason: "cash", retryAt: "14:30" } },
      { reason: "shares", expected: { reason: "shares", retryAt: "14:30" } },
      { reason: "sponsoredGas", expected: { reason: "sponsoredGas", retryAt: "14:30" } }
    ] as const
  )("$reason", ({ expected, reason }) => {
    assert.deepStrictEqual(waitNote(reason, until, now, "UTC"), expected)
  })
})

describe("waitSentence", () => {
  const until = DateTime.makeUnsafe("2026-11-30T14:30:00Z")

  it.each(
    [
      {
        reason: "pricesPaused",
        expected: "Waiting: prices are paused, and this agent doesn't trade on them. It tries again at 14:30."
      },
      {
        reason: "pricesStale",
        expected: "Waiting: Chainlink's price is too old to trade on. It tries again at 14:30."
      },
      { reason: "noGas", expected: "Waiting: your account needs a little ETH for gas. It tries again at 14:30." },
      {
        reason: "gasPrice",
        expected: "Waiting: gas costs more right now than this agent's gas budget allows. It tries again at 14:30."
      },
      { reason: "gasSpent", expected: "Waiting: this agent has used today's gas budget. It tries again at 14:30." },
      {
        reason: "dayEnding",
        expected: "Waiting: trades don't go out in the last minute of the UTC day. It tries again at 14:30."
      },
      { reason: "unavailable", expected: "Waiting: Base isn't answering right now. It tries again at 14:30." },
      {
        reason: "cash",
        expected: "Waiting: the cash it needs is promised to another trade that's on its way. It tries again at 14:30."
      },
      {
        reason: "shares",
        expected:
          "Waiting: the shares it sells are promised to another trade that's on its way. It tries again at 14:30."
      },
      {
        reason: "sponsoredGas",
        expected: "Waiting: this month's sponsored gas is spent, and your gas setting doesn't pay from your cash. " +
          "It tries again at 14:30."
      }
    ] as const
  )("$reason", ({ expected, reason }) => {
    assert.strictEqual(waitSentence(reason, until, now, "UTC"), expected)
  })
})
