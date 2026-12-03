// The intents that didn't simply fill: trades blocked by each policy, your plan's limit or a switch, left waiting for
// each reason (cash or shares another trade holds), switches between stocks, declined, expired, cancelled or failed,
// and the approvals the cast's asking agents wait on. Someone who just started has one
// buy waiting for gas, the typical account a few, the heavy user one of every kind.
import type { AgentId } from "@bluechip/domain/Ids"
import type { Decision, IntentSource, IntentStatus, Leg, WaitReason } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Usdc } from "@bluechip/domain/market/Units"
import { ENTITLEMENTS } from "@bluechip/domain/plans/Entitlements"
import { resetsAt } from "@bluechip/domain/plans/Plan"
import type { PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { previewId } from "../ids.ts"
import { automationOfAgent } from "./history.ts"
import type { MarketWorld } from "./model.ts"
import { priceAt } from "./prices.ts"
import { nextNumber, pricedTrade, utc } from "./records.ts"
import { refusal } from "./refusals.ts"
import { addApproval } from "./signing.ts"
import { addIntent, legOf } from "./trading.ts"

const HOUR = 3_600_000
const DAY = 24 * HOUR

interface Story {
  /** The cast agent's number, or `null` for your own trade. */
  readonly agent: number | null
  readonly symbol: StockSymbol
  readonly side: "buy" | "sell" | "switch"
  /** A switch's other stock. */
  readonly to?: StockSymbol
  readonly dollars: number
  readonly status: IntentStatus
  readonly decision: ((at: number) => Decision) | null
  readonly daysAgo: number
  readonly heavyOnly: boolean
  readonly source?: IntentSource
  readonly reason?: string
}

const refused = (policy: PolicyId, error: string | null, stock: StockSymbol | null = null) => () =>
  refusal(policy, error, stock)

const limited = (at: number): Decision => ({
  _tag: "Limited",
  key: "intents.agentPerDay",
  limit: ENTITLEMENTS["intents.agentPerDay"].free as number,
  resetsAt: resetsAt("day", utc(at))
})

const waited = (reason: WaitReason, forMinutes: number) => (at: number): Decision => ({
  _tag: "Wait",
  reason,
  until: utc(at + forMinutes * 60_000)
})

const STORIES: ReadonlyArray<Story> = [
  {
    agent: 1,
    symbol: "NVDA",
    side: "buy",
    dollars: 90,
    status: "waiting",
    decision: waited("cash", 3),
    daysAgo: 0.002,
    heavyOnly: false,
    source: "assistant",
    reason: "Adding to NVIDIA while it's down."
  },
  {
    agent: 1,
    symbol: "AAPL",
    side: "switch",
    to: "MSFT",
    dollars: 1_400,
    status: "needsApproval",
    decision: () => ({ _tag: "OverLargestTrade", maxPerTrade: Usdc.make(BigInt(1_000_000_000)) }),
    daysAgo: 0.04,
    heavyOnly: false,
    source: "assistant",
    reason: "Microsoft's cloud is growing faster than Apple's phones."
  },
  {
    agent: 1,
    symbol: "NVDA",
    side: "switch",
    to: "AMZN",
    dollars: 300,
    status: "blocked",
    decision: refused("trade", "NotTradable", "AMZN"),
    daysAgo: 5,
    heavyOnly: true,
    source: "assistant"
  },
  {
    agent: 4,
    symbol: "TSLA",
    side: "sell",
    dollars: 450,
    status: "waiting",
    decision: waited("shares", 4),
    daysAgo: 0.003,
    heavyOnly: true,
    source: "automation",
    reason: "Tesla fell under your floor."
  },
  {
    agent: 2,
    symbol: "AAPL",
    side: "buy",
    dollars: 25,
    status: "blocked",
    decision: limited,
    daysAgo: 1.2,
    heavyOnly: true,
    source: "automation",
    reason: "Your weekly buy."
  },
  {
    agent: 1,
    symbol: "MSFT",
    side: "buy",
    dollars: 200,
    status: "blocked",
    decision: () => ({ _tag: "Switched", reason: "Prices are late from our data provider." }),
    daysAgo: 9,
    heavyOnly: true,
    source: "assistant"
  },
  {
    agent: 2,
    symbol: "AAPL",
    side: "buy",
    dollars: 25,
    status: "expired",
    decision: waited("sponsoredGas", 60 * 24),
    daysAgo: 35,
    heavyOnly: true,
    source: "automation",
    reason: "Your weekly buy."
  },
  {
    agent: 1,
    symbol: "NVDA",
    side: "buy",
    dollars: 800,
    status: "blocked",
    decision: refused("stockCap", "OverStockCap", "NVDA"),
    daysAgo: 3,
    heavyOnly: false,
    source: "assistant",
    reason: "NVIDIA looks cheap after the sell-off."
  },
  {
    agent: 1,
    symbol: "AAPL",
    side: "buy",
    dollars: 300,
    status: "waiting",
    decision: waited("gasPrice", 50),
    daysAgo: 0.1,
    heavyOnly: false,
    source: "assistant"
  },
  {
    agent: 2,
    symbol: "AAPL",
    side: "buy",
    dollars: 25,
    status: "blocked",
    decision: refused("tradesPerDay", null),
    daysAgo: 0.05,
    heavyOnly: false,
    source: "automation",
    reason: "Your weekly buy."
  },
  {
    agent: null,
    symbol: "MSFT",
    side: "buy",
    dollars: 150,
    status: "failed",
    decision: null,
    daysAgo: 6,
    heavyOnly: false
  },
  {
    agent: 1,
    symbol: "MSFT",
    side: "buy",
    dollars: 1_500,
    status: "declined",
    decision: () => ({ _tag: "OverLargestTrade", maxPerTrade: Usdc.make(BigInt(1_000_000_000)) }),
    daysAgo: 9,
    heavyOnly: false,
    source: "assistant",
    reason: "Microsoft's cloud numbers beat expectations."
  },
  {
    agent: 1,
    symbol: "NVDA",
    side: "sell",
    dollars: 400,
    status: "expired",
    decision: waited("pricesStale", 30),
    daysAgo: 15,
    heavyOnly: true
  },
  {
    agent: 2,
    symbol: "AAPL",
    side: "buy",
    dollars: 25,
    status: "expired",
    decision: waited("gasSpent", 600),
    daysAgo: 6,
    heavyOnly: true
  },
  {
    agent: 4,
    symbol: "TSLA",
    side: "sell",
    dollars: 520,
    status: "expired",
    decision: waited("noGas", 240),
    daysAgo: 45,
    heavyOnly: true
  },
  {
    agent: 5,
    symbol: "META",
    side: "buy",
    dollars: 640,
    status: "cancelled",
    decision: waited("dayEnding", 2),
    daysAgo: 20,
    heavyOnly: true
  },
  {
    agent: 7,
    symbol: "MSFT",
    side: "buy",
    dollars: 100,
    status: "expired",
    decision: waited("unavailable", 5),
    daysAgo: 100,
    heavyOnly: true
  },
  {
    agent: 9,
    symbol: "NVDA",
    side: "buy",
    dollars: 350,
    status: "expired",
    decision: waited("pricesPaused", 2_000),
    daysAgo: 150,
    heavyOnly: true
  },
  {
    agent: 1,
    symbol: "NVDA",
    side: "buy",
    dollars: 250,
    status: "failed",
    decision: () => ({ _tag: "Passes", callGasLimit: BigInt(398_000) }),
    daysAgo: 11,
    heavyOnly: true
  },
  {
    agent: 3,
    symbol: "AMZN",
    side: "buy",
    dollars: 2_200,
    status: "blocked",
    decision: refused("rebalance", "Overshoots", "AMZN"),
    daysAgo: 10,
    heavyOnly: true,
    source: "automation"
  },
  {
    agent: 4,
    symbol: "TSLA",
    side: "sell",
    dollars: 600,
    status: "blocked",
    decision: refused("stopLossFloor", "AboveFloor", "TSLA"),
    daysAgo: 25,
    heavyOnly: true,
    source: "automation",
    reason: "Tesla fell 6% this morning."
  },
  {
    agent: 5,
    symbol: "META",
    side: "buy",
    dollars: 900,
    status: "blocked",
    decision: refused("rebalance", "NoProgress"),
    daysAgo: 8,
    heavyOnly: true,
    source: "automation"
  },
  {
    agent: 7,
    symbol: "MSFT",
    side: "buy",
    dollars: 400,
    status: "blocked",
    decision: refused("cashReserve", "UnderCashReserve"),
    daysAgo: 110,
    heavyOnly: true,
    source: "automation"
  },
  {
    agent: 9,
    symbol: "NVDA",
    side: "buy",
    dollars: 500,
    status: "blocked",
    decision: refused("fairPrice", "UnfairPrice", "NVDA"),
    daysAgo: 170,
    heavyOnly: true
  },
  {
    agent: 9,
    symbol: "NVDA",
    side: "sell",
    dollars: 700,
    status: "blocked",
    decision: refused("slippageBudget", "OverSlippageBudget"),
    daysAgo: 140,
    heavyOnly: true
  },
  {
    agent: 1,
    symbol: "AAPL",
    side: "buy",
    dollars: 2,
    status: "blocked",
    decision: refused("tradeSize", "TooSmall"),
    daysAgo: 18,
    heavyOnly: true,
    source: "assistant"
  },
  {
    agent: 2,
    symbol: "AAPL",
    side: "buy",
    dollars: 25,
    status: "blocked",
    decision: refused("gasBudget", null),
    daysAgo: 4,
    heavyOnly: true,
    source: "automation"
  },
  {
    agent: 3,
    symbol: "MSFT",
    side: "buy",
    dollars: 760,
    status: "expired",
    decision: () => ({ _tag: "Ask", because: "automation" }),
    daysAgo: 12,
    heavyOnly: true,
    source: "automation"
  }
]

// A starter's agent tried a second small Nvidia buy a few minutes ago, while gas was high.
const STARTER_STORIES: ReadonlyArray<Story> = [
  {
    agent: 1,
    symbol: "NVDA",
    side: "buy",
    dollars: 15,
    status: "waiting",
    decision: waited("gasPrice", 40),
    daysAgo: 0.01,
    heavyOnly: false,
    source: "assistant",
    reason: "NVIDIA dipped this morning."
  }
]

/** Adds the cast's stories and its asking agents' approvals to the world. */
export const addStories = (world: MarketWorld, now: number) => {
  const { cast, market } = world
  if (cast.scenario === "newPerson") return

  for (const story of cast.scenario === "starter" ? STARTER_STORIES : STORIES) {
    if (story.heavyOnly && cast.scenario !== "heavy") continue
    const agent = story.agent === null
      ? null
      : cast.agents.find((candidate) => candidate.id === previewId("agent", story.agent!))
    if (agent === undefined || (agent !== null && agent.ageDays <= story.daysAgo)) continue

    const at = now - story.daysAgo * DAY
    const agentId: AgentId | null = agent?.id ?? null
    const sold = legOf(market, story.symbol, story.side === "buy" ? "buy" : "sell", story.dollars)
    const leg: Leg = story.side === "switch" && "shares" in sold.amount ?
      { symbol: story.symbol, side: "switch", to: story.to!, amount: sold.amount } :
      sold
    const tradeId = story.status === "failed" ? failedTrade(world, story, agentId, at) : null
    const automationId = agent === null || story.source !== "automation" ? null : automationOfAgent(cast, agent)
    const open = story.status === "waiting"

    addIntent(market, {
      agentId,
      source: story.source ?? (agent === null ? "owner" : "assistant"),
      leg,
      ...(story.reason === undefined ? {} : { reason: story.reason }),
      status: story.status,
      decision: story.decision?.(at) ?? null,
      tradeId,
      expiresAt: open ? now + 6 * HOUR : story.status === "expired" ? at + 24 * HOUR : null,
      at,
      updatedAt: story.status === "expired" ? at + 24 * HOUR : at + 4 * 60_000
    }, automationId)
  }

  for (const agent of cast.agents.filter((candidate) => candidate.state === "asking")) {
    addApproval(world, agent, cast.scenario === "heavy" ? 3 : 2, now - 2 * HOUR)
  }
}

const failedTrade = (world: MarketWorld, story: Story, agentId: AgentId | null, at: number) => {
  const { market } = world
  const n = nextNumber(market)
  const trade = pricedTrade({
    n,
    symbol: story.symbol,
    side: story.side === "buy" ? "buy" : "sell",
    amount: legOf(market, story.symbol, story.side === "buy" ? "buy" : "sell", story.dollars).amount,
    reference: priceAt(market.book, market.prices.get(story.symbol)!, at),
    referenceStatus: "live",
    gapBps: 7,
    agentId,
    status: "failed",
    at,
    settledAt: at + 22_000
  })
  market.trades.push({ trade, automationId: null })
  return trade.id
}
