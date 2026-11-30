import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { tradeInit } from "@bluechip/chain/policies/TradeConfig"
import { Usdc } from "@bluechip/domain/market/Units"
import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { assert, describe, it } from "@effect/vitest"
import { zeroAddress } from "viem"

const AGENT = "0x00000000000000000000000000000000000000000000000000000000000a6e47"
const base = deploymentOf("base")

describe("tradeInit", () => {
  it("an agent trading NVDA and MSTR both ways on every venue: their pools, the hop pools and every venue", () => {
    const spec = new AgentSpec({
      policies: [
        {
          id: "trade",
          config: { stocks: ["NVDA", "MSTR"], direction: "both", dailyBudget: Usdc.make(2_000_000_000n) }
        },
        { id: "venues", config: { venues: ["single", "paths", "kyber", "zeroEx"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(500_000_000n), minPerTrade: Usdc.make(5_000_000n) } }
      ]
    })

    assert.deepStrictEqual(tradeInit(base, spec, AGENT), {
      version: 1,
      settings: { mode: 2, maxPairs: 4, maxUsdcIn: 500_000_000n, dailyBudget: 2_000_000_000n },
      agent: AGENT,
      stocks: ["0xb20000000000000000000078ee7ce2fE4908108C", "0xb2000000000000000000004884b426556b92883d"],
      pools: [
        {
          tokenA: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          tokenB: "0xb20000000000000000000078ee7ce2fE4908108C",
          tickSpacing: 10
        },
        {
          tokenA: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          tokenB: "0xb2000000000000000000004884b426556b92883d",
          tickSpacing: 10
        },
        {
          tokenA: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          tokenB: "0x4200000000000000000000000000000000000006",
          tickSpacing: 50
        },
        {
          tokenA: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          tokenB: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
          tickSpacing: 50
        },
        {
          tokenA: "0xb20000000000000000000078ee7ce2fE4908108C",
          tokenB: "0x4200000000000000000000000000000000000006",
          tickSpacing: 50
        },
        {
          tokenA: "0xb2000000000000000000004884b426556b92883d",
          tokenB: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
          tickSpacing: 10
        }
      ],
      venues: [
        { kind: 0, shapes: 3, target: "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418", settler: zeroAddress },
        { kind: 1, shapes: 0, target: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", settler: zeroAddress },
        {
          kind: 2,
          shapes: 0,
          target: "0x0000000000001fF3684f28c67538d4D072C22734",
          settler: "0x103502909141F7025a94b7b99A276dCD128e21a8"
        }
      ]
    })
  })

  it("a seller of NVDA in its pool only: no hop pools, MetaDEX's single swaps", () => {
    const spec = new AgentSpec({
      policies: [
        { id: "trade", config: { stocks: ["NVDA"], direction: "sell", dailyBudget: Usdc.make(0n) } },
        { id: "venues", config: { venues: ["single"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(5_000_000n) } }
      ]
    })

    assert.deepStrictEqual(tradeInit(base, spec, AGENT), {
      version: 1,
      settings: { mode: 1, maxPairs: 4, maxUsdcIn: 100_000_000n, dailyBudget: 0n },
      agent: AGENT,
      stocks: ["0xb20000000000000000000078ee7ce2fE4908108C"],
      pools: [{
        tokenA: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        tokenB: "0xb20000000000000000000078ee7ce2fE4908108C",
        tickSpacing: 10
      }],
      venues: [{ kind: 0, shapes: 1, target: "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418", settler: zeroAddress }]
    })
  })

  it("paths alone: MetaDEX with only the path shape", () => {
    const spec = new AgentSpec({
      policies: [
        { id: "trade", config: { stocks: ["NVDA"], direction: "buy", dailyBudget: Usdc.make(100_000_000n) } },
        { id: "venues", config: { venues: ["paths"] } },
        { id: "tradeSize", config: { maxPerTrade: Usdc.make(100_000_000n), minPerTrade: Usdc.make(5_000_000n) } }
      ]
    })

    assert.deepStrictEqual(tradeInit(base, spec, AGENT).venues, [
      { kind: 0, shapes: 2, target: "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418", settler: zeroAddress }
    ])
  })
})
