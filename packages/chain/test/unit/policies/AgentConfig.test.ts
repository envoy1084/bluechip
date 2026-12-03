import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { currentContracts, sessionContracts } from "@bluechip/chain/Deployment"
import { agentInit, NO_CARRY } from "@bluechip/chain/policies/AgentConfig"
import { catalogOf } from "@bluechip/chain/policies/CatalogConfig"
import { Price, Shares, Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { TradeConfig } from "@bluechip/domain/policies/Trade"
import { assert, describe, it } from "@effect/vitest"
import { concat, encodePacked } from "viem"
import { wideDeployment } from "../../fixtures/Deployments.ts"
import { baseOnV2, v1, V2_RULES } from "../../fixtures/Versions.ts"

const AGENT = "0x00000000000000000000000000000000000000000000000000000000000a6e47"
const ON_LANE_2 = { key: AGENT, lane: 2 } as const
const SESSION_HOOK = "0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519"
const base = deploymentOf("base")
const trading = (config: Omit<TradeConfig, "held" | "tradeWhilePaused"> & Partial<TradeConfig>) => ({
  id: "trade" as const,
  config: { held: [], tradeWhilePaused: false, ...config }
})

describe("agentInit", () => {
  it("a stop-loss seller of NVDA through Kyber: NVDA alone, Aerodrome and Kyber, its rules in StandardRules' order", () => {
    const spec = new AgentSpec({
      policies: [
        trading({ stocks: ["NVDA"], direction: "sell", dailyBudget: Usdc.make(0n) }),
        { id: "venues", config: { venues: ["kyber", "pools"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(5_000_000n) } },
        { id: "fairPrice", config: { collarBps: 100 } },
        { id: "stopLossFloor", config: { floors: [{ symbol: "NVDA", price: Price.make(9_000_000_000n) }] } },
        { id: "slippageBudget", config: { budgetUsdc: Usdc.make(7_000_000n) } }
      ]
    })

    const init = agentInit(base, spec, ON_LANE_2)

    assert.deepStrictEqual(init, {
      version: 0xa3,
      agent: AGENT,
      lane: 2,
      hook: SESSION_HOOK,
      catalog: catalogOf(base),
      mode: 1,
      scope: 0,
      prices: { tradeWhilePaused: false, liveAge: 93_600, pausedAge: 288_000 },
      maxLegs: 8,
      // NVDA is the catalog's tenth stock.
      assets: [9],
      tradable: 1n,
      venues: [0, 1],
      maxCashIn: 100_000_000n,
      dailyCash: 0n,
      ruleSets: [{
        ruleSet: currentContracts(base).standardRules,
        rules: concat([
          encodePacked(["uint8", "uint16", "uint128", "uint128"], [1, 32, 5n * 10n ** 18n, 100n * 10n ** 18n]),
          encodePacked(["uint8", "uint16", "uint16", "uint16"], [2, 4, 100, 50]),
          encodePacked(["uint8", "uint16", "uint128"], [5, 16, 90n * 10n ** 18n]),
          encodePacked(["uint8", "uint16", "uint128", "uint32"], [7, 20, 7n * 10n ** 18n, 604_800])
        ])
      }],
      carry: NO_CARRY
    })
  })

  it("a rebalancer: every priced stock in the portfolio scope, NVDA and AAPL tradable, cash and each target", () => {
    const spec = new AgentSpec({
      policies: [
        trading({ stocks: ["NVDA", "AAPL"], direction: "both", dailyBudget: Usdc.make(500_000_000n) }),
        { id: "venues", config: { venues: ["pools"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(400_000_000n), minPerTrade: Usdc.make(5_000_000n) } },
        { id: "fairPrice", config: { collarBps: 80 } },
        {
          id: "rebalance",
          config: {
            targets: [{ asset: "USDC", weight: 2000 }, { asset: "NVDA", weight: 5000 }, {
              asset: "AAPL",
              weight: 3000
            }],
            triggerBps: 500
          }
        },
        { id: "slippageBudget", config: { budgetUsdc: Usdc.make(35_000_000n) } }
      ]
    })

    const init = agentInit(base, spec, ON_LANE_2)
    const targets = [3000, 0, 0, 0, 0, 0, 0, 0, 0, 5000, 0, 0, 0]

    assert.deepStrictEqual([init.mode, init.scope, init.assets, init.tradable], [
      2,
      1,
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      // AAPL (first) and NVDA (tenth).
      (1n << 0n) | (1n << 9n)
    ])
    // The trade size, the fair price, then the target mix (the weekly loss limit follows it).
    const expected = concat([
      encodePacked(["uint8", "uint16", "uint128", "uint128"], [1, 32, 5n * 10n ** 18n, 400n * 10n ** 18n]),
      encodePacked(["uint8", "uint16", "uint16", "uint16"], [2, 4, 80, 40]),
      encodePacked(
        ["uint8", "uint16", "uint16", "uint16", "uint16", "uint16", "uint16", ...targets.map(() => "uint16")],
        [6, 10 + 2 * 13, 2000, 100, 5, 10, 80, ...targets] as never
      )
    ])
    assert.strictEqual(init.ruleSets[0]!.rules.slice(0, expected.length), expected)
  })

  it("a buyer that holds stocks it never trades: they're read with it, but not tradable", () => {
    const spec = new AgentSpec({
      policies: [
        trading({ stocks: ["TSLA"], held: ["AAPL"], direction: "buy", dailyBudget: Usdc.make(200_000_000n) }),
        { id: "venues", config: { venues: ["pools"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(50_000_000n), minPerTrade: Usdc.make(5_000_000n) } }
      ]
    })

    const init = agentInit(base, spec, ON_LANE_2)

    assert.deepStrictEqual([init.assets, init.tradable, init.ruleSets.length], [[0, 12], 2n, 1])
  })

  it("on 18-decimal cash and shares: its cash limits and share limits in the tokens' own units", () => {
    const spec = new AgentSpec({
      policies: [
        trading({ stocks: ["TSLA"], direction: "sell", dailyBudget: Usdc.make(200_000_000n) }),
        { id: "venues", config: { venues: ["pools"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(50_000_000n), minPerTrade: Usdc.make(5_000_000n) } },
        {
          id: "unitLimits",
          config: {
            limits: [{ symbol: "TSLA", perOperation: Shares.make(150_000_000n), perDay: Shares.make(400_000_000n) }]
          }
        }
      ]
    })

    const init = agentInit(wideDeployment, spec, ON_LANE_2)

    assert.deepStrictEqual([init.maxCashIn, init.dailyCash], [50n * 10n ** 18n, 200n * 10n ** 18n])
    assert.isTrue(
      init.ruleSets[0]!.rules.endsWith(
        encodePacked(["uint8", "uint16", "uint128", "uint128"], [8, 32, 15n * 10n ** 17n, 4n * 10n ** 18n]).slice(2)
      )
    )
  })
})

describe("agentInit moving an agent", () => {
  const spec = new AgentSpec({
    policies: [
      trading({ stocks: ["NVDA"], direction: "buy", dailyBudget: Usdc.make(200_000_000n) }),
      { id: "venues", config: { venues: ["pools"] } },
      { id: "tradeSize", config: { maxPerTrade: Usdc.make(50_000_000n), minPerTrade: Usdc.make(5_000_000n) } }
    ]
  })

  it("a session that moved its agent from v1 to v2: v1's guard, hook and rules carried into v2's", () => {
    const init = agentInit(baseOnV2, spec, ON_LANE_2, { ...sessionContracts(baseOnV2), movedFrom: v1 })

    assert.deepStrictEqual(init.carry, {
      fromGuard: v1.tradeGuard,
      fromHook: v1.sessionHook,
      ruleSets: [{ from: v1.standardRules, to: V2_RULES }]
    })
  })

  it("a session that moved nothing: nothing to carry", () => {
    const init = agentInit(baseOnV2, spec, ON_LANE_2, sessionContracts(baseOnV2))

    assert.deepStrictEqual(init.carry, NO_CARRY)
  })
})
