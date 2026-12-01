import { assert, describe, it } from "@effect/vitest"
import { hasEnded, runResultText, standingOf } from "../../../src/lib/automationWords.ts"

describe("standingOf", () => {
  it.each(
    [
      { name: "active, its last run fine", status: "active", runs: [{ outcome: "proposed" }], expected: "active" },
      { name: "active, never run", status: "active", runs: [], expected: "active" },
      { name: "active, its last run failed", status: "active", runs: [{ outcome: "failed" }], expected: "failing" },
      {
        name: "active, an earlier run failed",
        status: "active",
        runs: [{ outcome: "proposed" }, { outcome: "failed" }],
        expected: "active"
      },
      { name: "paused", status: "paused", runs: [{ outcome: "failed" }], expected: "paused" },
      { name: "expired", status: "expired", runs: [], expected: "expired" },
      { name: "deleted", status: "deleted", runs: [], expected: "ended" }
    ] as const
  )("$name", ({ expected, runs, status }) => {
    assert.strictEqual(standingOf({ status }, runs), expected)
  })
})

describe("hasEnded", () => {
  it.each(
    [
      { standing: "active", expected: false },
      { standing: "failing", expected: false },
      { standing: "paused", expected: false },
      { standing: "expired", expected: true },
      { standing: "ended", expected: true }
    ] as const
  )("$standing", ({ expected, standing }) => {
    assert.strictEqual(hasEnded(standing), expected)
  })
})

describe("runResultText", () => {
  it.each(
    [
      {
        name: "blocked by two rules",
        run: { result: "blocked", blockedBy: ["tradeSize", "cashReserve"] },
        expected: "Its trades were blocked by Most at once and Cash reserve, so nothing was traded."
      },
      {
        name: "blocked, no rule named",
        run: { result: "blocked", blockedBy: [] },
        expected: "Its trades were blocked, so nothing was traded."
      },
      {
        name: "partly traded, one rule blocking",
        run: { result: "partlyTraded", blockedBy: ["cashReserve"] },
        expected: "Some of its trades filled; the others didn't go through, blocked by Cash reserve."
      },
      {
        name: "partly traded, no rule named",
        run: { result: "partlyTraded", blockedBy: [] },
        expected: "Some of its trades filled; the others didn't go through."
      },
      { name: "traded", run: { result: "traded", blockedBy: [] }, expected: null }
    ] as const
  )("$name", ({ expected, run }) => {
    assert.strictEqual(runResultText(run), expected)
  })
})
