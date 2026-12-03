import { AutomationId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { AutomationPerformance, Costs } from "@bluechip/domain/performance/Performance"
import { assert, describe, it } from "@effect/vitest"
import { readResult, readViewOf } from "../../../../../src/features/assistant/model/readResult.ts"

const AUTOMATION = "automation_01jd8v4t5m6n7a8q9r0s1t2v3w"

describe("readViewOf", () => {
  it.each(
    [
      { name: "the account's results", tool: "getPerformance", params: {}, expected: "getPerformance" },
      {
        name: "a stock's results",
        tool: "getPerformance",
        params: { symbol: "NVDA", agentId: null, automationId: null },
        expected: "getStockPerformance"
      },
      {
        name: "an agent's results",
        tool: "getPerformance",
        params: { symbol: null, agentId: "agent_x", automationId: null },
        expected: "getAgentPerformance"
      },
      {
        name: "an automation's results",
        tool: "getPerformance",
        params: { symbol: null, agentId: null, automationId: AUTOMATION },
        expected: "getAutomationPerformance"
      },
      { name: "an agent's rules", tool: "getAgent", params: { show: "rules" }, expected: "getAgent" },
      { name: "an agent's journal", tool: "getAgent", params: { show: "journal" }, expected: "getAgentJournal" },
      { name: "a tool stored before the merge", tool: "getAgentHistory", params: {}, expected: "getAgentHistory" },
      { name: "a tool without a result card", tool: "remember", params: {}, expected: null }
    ] as const
  )("$name", ({ expected, params, tool }) => {
    assert.strictEqual(readViewOf(tool, params), expected)
  })
})

describe("readResult", () => {
  it("getAgent's journal: the journal view", () => {
    assert.deepStrictEqual(readResult("getAgent", { _tag: "journal", entries: [] }), {
      tool: "getAgentJournal",
      value: []
    })
  })

  it("getAgentJournal, stored before the merge: the same view", () => {
    assert.deepStrictEqual(readResult("getAgentJournal", []), { tool: "getAgentJournal", value: [] })
  })

  it("getPerformance answering for an automation: the automation's view", () => {
    const result = {
      automationId: AUTOMATION,
      runs: 3,
      outcomes: [],
      trades: 2,
      bought: "100000000",
      sold: "0",
      realised: "0",
      costs: { fees: "0", bluechipFees: "0", slippage: "0", gasWei: "0" },
      lastRunAt: null
    }

    assert.deepStrictEqual(readResult("getPerformance", result), {
      tool: "getAutomationPerformance",
      value: new AutomationPerformance({
        automationId: AutomationId.make(AUTOMATION),
        runs: 3,
        outcomes: [],
        trades: 2,
        bought: Usdc.make(100_000_000n),
        sold: Usdc.make(0n),
        realised: 0n,
        costs: new Costs({ fees: 0n, bluechipFees: 0n, slippage: 0n, gasWei: 0n }),
        lastRunAt: null
      })
    })
  })

  it("getAgent with a result it can't read: null", () => {
    assert.isNull(readResult("getAgent", { _tag: "usage", usage: "?" }))
  })
})
