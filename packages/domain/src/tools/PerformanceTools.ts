/**
 * Read tools over how you're doing: profit and loss, costs, and what each stock, agent and automation contributed,
 * from the ledger.
 *
 * @since 0.0.0
 */
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as Schema from "effect/Schema"
import { StockSymbol } from "../market/Market.ts"
import {
  AgentPerformance,
  AutomationPerformance,
  type Costs,
  PortfolioPerformance,
  StockPerformance
} from "../performance/Performance.ts"
import { Caller, ToolProblem } from "./Caller.ts"
import { AgentIdParam, AutomationIdParam } from "./Params.ts"
import { Risk } from "./Risk.ts"
import { say, shares, usd } from "./Words.ts"

const signed = (amount: bigint) => (amount < BigInt(0) ? `−${usd(-amount)}` : `+${usd(amount)}`)

const eth = (wei: bigint) => `${(Number(wei) / 1e18).toFixed(6)} ETH`

const costLine = (costs: Costs) =>
  `Costs: ${usd(costs.fees)} in pool fees, ${signed(costs.slippage)} of slippage against Chainlink, ` +
  `${eth(costs.gasWei)} of gas.`

const portfolioLines = (performance: PortfolioPerformance) => [
  `Realised ${signed(performance.realised)}, unrealised ${signed(performance.unrealised)}: stocks cost ` +
  `${usd(performance.cost)}, worth ${usd(performance.value)} now, over ${performance.trades} trades.`,
  costLine(performance.costs),
  ...performance.stocks.map((line) =>
    `${line.symbol}: ${shares(line.shares)} shares, cost ${usd(line.cost)}, worth ${usd(line.value)}, ` +
    `realised ${signed(line.realised)}, unrealised ${signed(line.unrealised)}`
  ),
  ...performance.agents.map((line) =>
    `Agent ${line.name} (${line.agentId}): realised ${signed(line.realised)}, unrealised ` +
    `${signed(line.unrealised)}, ${line.trades} trades`
  ),
  ...(performance.flagged === 0 ?
    [] :
    [`${performance.flagged} balance changes came from outside bluechip and are valued at the market price.`])
]

const stockLines = (stock: StockPerformance) => [
  `${stock.symbol}: ${shares(stock.shares)} shares, cost ${usd(stock.cost)}, worth ${usd(stock.value)}; ` +
  `realised ${signed(stock.realised)}, unrealised ${signed(stock.unrealised)}, ${stock.trades} trades.`,
  costLine(stock.costs),
  `${stock.lots.length} lots held${stock.lots.some((lot) => lot.flagged) ? ", some found outside bluechip" : ""}.`
]

const agentLines = (agent: AgentPerformance) => [
  `Realised ${signed(agent.realised)}, unrealised ${signed(agent.unrealised)}; bought ${usd(agent.bought)}, ` +
  `sold ${usd(agent.sold)} in ${agent.trades} trades.`,
  costLine(agent.costs),
  `Rules blocked ${agent.blocked} of ${agent.decided} decided trades` +
  (agent.blockedBy.length === 0 ? "." : `: ${agent.blockedBy.map((row) => `${row.policy} ${row.count}`).join(", ")}.`),
  ...(agent.drift === null || agent.drift.length === 0 ?
    [] :
    [
      `Drift from its target mix now ${agent.drift.at(-1)!.driftBps / 100}% (rebalances at ` +
      `${agent.drift.at(-1)!.triggerBps / 100}%).`
    ])
]

const automationLines = (automation: AutomationPerformance) => [
  `${automation.runs} runs` +
  (automation.outcomes.length === 0 ?
    "" :
    ` (${automation.outcomes.map((row) => `${row.count} ${row.result}`).join(", ")})`) +
  `, ${automation.trades} trades: bought ${usd(automation.bought)}, sold ${usd(automation.sold)}, realised ` +
  `${signed(automation.realised)}.`,
  costLine(automation.costs)
]

/**
 * How the user is doing, from the ledger: the whole account, or one stock, agent or automation (at most one of
 * `symbol`, `agentId` and `automationId`).
 *
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const GetPerformance = Tool.make("getPerformance", {
  description:
    "Results from bluechip's ledger (FIFO cost basis): profit realised and unrealised, cost, value, trades " +
    "and trading costs. All null: the whole account, with each stock's and agent's share. A symbol: that stock and " +
    "its lots. An agentId: what that agent bought and sold, and how often its rules blocked it. An automationId: its " +
    "runs and their trades. Give at most one.",
  parameters: Schema.Struct({
    symbol: Schema.NullOr(StockSymbol),
    agentId: Schema.NullOr(AgentIdParam),
    automationId: Schema.NullOr(AutomationIdParam)
  }),
  success: Schema.Union([PortfolioPerformance, StockPerformance, AgentPerformance, AutomationPerformance]),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (performance) =>
    say(
      performance instanceof StockPerformance ?
        stockLines(performance) :
        performance instanceof AgentPerformance ?
        agentLines(performance) :
        performance instanceof AutomationPerformance ?
        automationLines(performance) :
        portfolioLines(performance)
    )
}).annotate(Risk, "read")

/**
 * The performance tools, on their own: the server implements them apart from the rest of the toolkit.
 *
 * @stability unstable
 * @category toolkits
 * @since 0.0.0
 */
export const PerformanceToolkit = Toolkit.make(GetPerformance)
