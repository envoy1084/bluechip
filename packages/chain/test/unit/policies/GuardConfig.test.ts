import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { guardInit } from "@bluechip/chain/policies/GuardConfig"
import { Price, Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { assert, describe, it } from "@effect/vitest"
import { encodeAbiParameters } from "viem"

const AGENT = "0x00000000000000000000000000000000000000000000000000000000000a6e47"
const base = deploymentOf("base")

describe("guardInit", () => {
  it("a stop-loss seller of NVDA through Kyber: traded scope, its floor at NVDA's market, Kyber's router opaque", () => {
    const spec = new AgentSpec({
      policies: [
        { id: "trade", config: { stocks: ["NVDA"], direction: "sell", dailyBudget: Usdc.make(0n) } },
        { id: "venues", config: { venues: ["single", "kyber"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(5_000_000n) } },
        { id: "fairPrice", config: { collarBps: 100, tradeWhilePaused: false } },
        { id: "stopLossFloor", config: { floors: [{ symbol: "NVDA", price: Price.make(9_000_000_000n) }] } }
      ]
    })

    const init = guardInit(base, spec, AGENT)

    // Every stock is a market, ascending by token; NVDA, the eighth, is the only tradable one.
    assert.deepStrictEqual(init.markets.map((market) => [market.token, market.feed, market.tradable]), [
      ["0xb20000000000000000000016e38FD364d271Ba28", "0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA", false],
      ["0xB20000000000000000000019f6E7C675b73C2e4D", "0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33", false],
      ["0xb2000000000000000000001e800a7f5189430cD0", "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4", false],
      ["0xb2000000000000000000002D0BA3164cc74f58B7", "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2", false],
      ["0xb200000000000000000000397293Cb8cda9a10c5", "0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA", false],
      ["0xb2000000000000000000004884b426556b92883d", "0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a", false],
      ["0xB2000000000000000000004AFF16039bA04bdFBc", "0xAB657C39bac0D5886250D70849e2E3E008F2EECB", false],
      ["0xb20000000000000000000078ee7ce2fE4908108C", "0x04689a41629776563E6822F76f2e57D148d28513", true],
      ["0xb2000000000000000000007b9fcbd005511aCBd5", "0x6A634B235903C4ad6376892180d6fF8612e3Fa68", false],
      ["0xb2000000000000000000008bC8786B856E61707C", "0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D", false],
      ["0xB200000000000000000000Ab99cFa739E253872B", "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c", false],
      ["0xb200000000000000000000C2e324d24d7eEcd1fb", "0x787f13dEa48Db0897CbCDD985de77809D837F988", false],
      ["0xb200000000000000000000d9192b6B456483C2E8", "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295", false]
    ])
    assert.deepStrictEqual({ ...init, markets: [] }, {
      version: 1,
      mode: 1,
      scope: 0,
      prices: { tradeWhilePaused: false, liveAge: 93_600, pausedAge: 288_000 },
      markets: [],
      rules: [
        {
          kind: 1,
          config: encodeAbiParameters([{ type: "uint64" }, { type: "uint64" }], [5_000_000n, 100_000_000n])
        },
        { kind: 2, config: encodeAbiParameters([{ type: "uint16" }, { type: "uint16" }], [100, 50]) },
        {
          kind: 5,
          config: encodeAbiParameters([{ type: "tuple", components: [{ type: "uint64[]" }] }], [[[
            0n,
            0n,
            0n,
            0n,
            0n,
            0n,
            0n,
            9_000_000_000n,
            0n,
            0n,
            0n,
            0n,
            0n
          ]]])
        }
      ],
      opaqueSpenders: ["0x6131B5fae19EA4f9D964eAc0408E4408b66337b5"],
      agent: AGENT
    })
  })

  it("a rebalancer: portfolio scope, cash and each market's target, the band from its trigger", () => {
    const spec = new AgentSpec({
      policies: [
        { id: "trade", config: { stocks: ["NVDA", "AAPL"], direction: "rebalance", dailyBudget: Usdc.make(0n) } },
        { id: "venues", config: { venues: ["single", "zeroEx"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(400_000_000n), minPerTrade: Usdc.make(5_000_000n) } },
        { id: "fairPrice", config: { collarBps: 80, tradeWhilePaused: true } },
        {
          id: "rebalance",
          config: {
            targets: [{ asset: "USDC", weight: 2000 }, { asset: "NVDA", weight: 5000 }, {
              asset: "AAPL",
              weight: 3000
            }],
            triggerBps: 500
          }
        }
      ]
    })

    const init = guardInit(base, spec, AGENT)

    assert.deepStrictEqual(
      [init.mode, init.scope, init.prices.tradeWhilePaused, init.opaqueSpenders, init.rules.map((rule) => rule.kind)],
      [3, 1, true, ["0x0000000000001fF3684f28c67538d4D072C22734"], [1, 2, 6]]
    )
    assert.strictEqual(
      init.rules[2]!.config,
      encodeAbiParameters([{
        type: "tuple",
        components: [
          { type: "uint16" },
          { type: "uint16[]" },
          { type: "uint16" },
          { type: "uint16" },
          { type: "uint16" },
          { type: "uint16" }
        ]
      }], [[2000, [0, 0, 0, 0, 0, 0, 0, 5000, 0, 0, 0, 3000, 0], 100, 5, 10, 80]])
    )
  })
})
