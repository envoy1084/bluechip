import { AgentGas, AgentUsage, PolicyUsage } from "@bluechip/domain/agents/Agent"
import { assert, describe, it } from "@effect/vitest"
import { limitLine } from "../../../src/lib/agentState.ts"

const now = new Date("2026-11-30T10:00:00Z")

describe("limitLine", () => {
  it.each(
    [
      {
        name: "nothing used up",
        policies: [{ policy: "trade", unit: "usd", used: BigInt(10_000_000), limit: BigInt(250_000_000) }],
        expected: null
      },
      {
        name: "a sell-only agent's budget of $0 never counts",
        policies: [{ policy: "trade", unit: "usd", used: BigInt(0), limit: BigInt(0) }],
        expected: null
      },
      {
        name: "today's budget used",
        policies: [{ policy: "trade", unit: "usd", used: BigInt(250_000_000), limit: BigInt(250_000_000) }],
        expected: "Used today's $250 budget. Starts again at 00:00 your time, midnight UTC."
      },
      {
        name: "every trade of the day made",
        policies: [{ policy: "tradesPerDay", unit: "count", used: BigInt(5), limit: BigInt(5) }],
        expected: "Made all 5 of today's trades. Starts again at 00:00 your time, midnight UTC."
      },
      {
        name: "today's gas used",
        policies: [{ policy: "gasBudget", unit: "wei", used: BigInt(10), limit: BigInt(10) }],
        expected: "Used today's gas budget. Starts again at 00:00 your time, midnight UTC."
      },
      {
        name: "the week's slippage budget lost",
        policies: [{ policy: "slippageBudget", unit: "usd", used: BigInt(15_000_000), limit: BigInt(15_000_000) }],
        expected: "Lost this week's $15 slippage budget to prices. It frees up as those trades age out."
      }
    ] as const
  )("$name", ({ expected, policies }) => {
    const usage = new AgentUsage({
      policies: policies.map((counted) => new PolicyUsage(counted)),
      gasThisMonth: new AgentGas({ sponsoredUsd: 0, usdcUsd: 0 })
    })

    assert.strictEqual(limitLine(usage, now), expected)
  })
})
