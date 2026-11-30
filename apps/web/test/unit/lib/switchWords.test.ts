import { SwitchedOff, SystemStatus } from "@bluechip/domain/api/SystemApi"
import { assert, describe, it } from "@effect/vitest"
import { switchedReason, switchedText, switchNotices } from "../../../src/lib/switchWords.ts"
import { nameOf } from "../../fixtures/stockNames.ts"

describe("switchNotices", () => {
  it.each(
    [
      { name: "everything on", off: [], bundlerHealthy: true, expected: [] },
      {
        name: "trading off everywhere",
        off: [{ name: "trading", stocks: [], reason: "Base is upgrading." }],
        bundlerHealthy: true,
        expected: [{ part: "trading", stocks: [], reason: "Base is upgrading." }]
      },
      {
        name: "trading off for some stocks, by name",
        off: [{ name: "trading", stocks: ["NVDA", "TSLA"], reason: null }],
        bundlerHealthy: true,
        expected: [{ part: "stocks", stocks: ["Nvidia", "Tesla"], reason: null }]
      },
      {
        name: "several off, trading first",
        off: [
          { name: "telegram", stocks: [], reason: null },
          { name: "assistant", stocks: [], reason: null },
          { name: "trading", stocks: ["NVDA"], reason: "Nvidia's price feed is late." },
          { name: "sponsorship", stocks: [], reason: null },
          { name: "automations", stocks: [], reason: null }
        ],
        bundlerHealthy: true,
        expected: [
          { part: "stocks", stocks: ["Nvidia"], reason: "Nvidia's price feed is late." },
          { part: "sponsorship", stocks: [], reason: null },
          { part: "automations", stocks: [], reason: null },
          { part: "assistant", stocks: [], reason: null },
          { part: "telegram", stocks: [], reason: null }
        ]
      },
      {
        name: "the bundler not answering",
        off: [],
        bundlerHealthy: false,
        expected: [{ part: "bundler", stocks: [], reason: null }]
      },
      {
        name: "the bundler not answering while some stocks are off",
        off: [{ name: "trading", stocks: ["NVDA"], reason: null }],
        bundlerHealthy: false,
        expected: [
          { part: "stocks", stocks: ["Nvidia"], reason: null },
          { part: "bundler", stocks: [], reason: null }
        ]
      },
      {
        name: "the bundler not answering while every trade is paused",
        off: [{ name: "trading", stocks: [], reason: null }],
        bundlerHealthy: false,
        expected: [{ part: "trading", stocks: [], reason: null }]
      }
    ] as const
  )("$name", ({ bundlerHealthy, expected, off }) => {
    const status = new SystemStatus({ off: off.map((part) => new SwitchedOff(part)), bundlerHealthy })

    assert.deepStrictEqual(switchNotices(status, nameOf), expected)
  })
})

describe("switchedText", () => {
  it.each(
    [
      {
        name: "a reason",
        reason: "Nvidia's price feed is late.",
        expected: "Not sent: bluechip has paused trading for now. Nvidia's price feed is late."
      },
      {
        name: "a reason without a full stop",
        reason: "Base is upgrading",
        expected: "Not sent: bluechip has paused trading for now. Base is upgrading."
      },
      { name: "no reason", reason: "  ", expected: "Not sent: bluechip has paused trading for now." }
    ] as const
  )("$name", ({ expected, reason }) => {
    assert.strictEqual(switchedText({ _tag: "Switched", reason }), expected)
  })
})

describe("switchedReason", () => {
  it("a reason", () => {
    assert.strictEqual(
      switchedReason({ _tag: "Switched", reason: "Base is upgrading." }),
      "bluechip has paused trading for now. Base is upgrading."
    )
  })
})
