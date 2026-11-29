import { localDeployment } from "@bluechip/chain/deployments/Base"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { readFeed } from "@bluechip/devnet/Feeds"
import { liquidityOf, poolOf, sqrtPriceOf } from "@bluechip/devnet/Pools"
import { balanceOf } from "@bluechip/devnet/Tokens"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"

// Within a basis point of price: half a basis point of `sqrtPriceX96`.
const ONE_BPS = 1

layer(DevnetTest.layer)("Devnet", (it) => {
  describe("setPrice", () => {
    it.effect("sets a hop token's feed", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet

        yield* devnet.setPrice("WETH", 312_345_000_000n)

        assert.strictEqual(yield* readFeed(devnet.anvil, localDeployment.hopTokens.weth.feed), 312_345_000_000n)
      }))
  })

  describe("fund", () => {
    it.effect.each(
      [
        { token: "USDC", amount: 250_000_000n },
        { token: "WETH", amount: 2_000_000_000_000_000_000n },
        { token: "cbBTC", amount: 5_000_000n },
        { token: "NVDA", amount: 300_000_000n }
      ] as const
    )("adds $amount of $token", ({ amount, token }) =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const account = privateKeyToAddress(generatePrivateKey())

        yield* devnet.fund(account, token, amount)
        yield* devnet.fund(account, token, amount)

        assert.strictEqual(yield* balanceOf(devnet.anvil, localDeployment, account, token), 2n * amount)
      }))
  })

  describe("sendOut", () => {
    it.effect("sends tokens out of the account, as the account", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const account = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(account, "cbBTC", 10_000_000n)

        yield* devnet.sendOut(account, "cbBTC", 4_000_000n)

        assert.strictEqual(yield* balanceOf(devnet.anvil, localDeployment, account, "cbBTC"), 6_000_000n)
      }))
  })

  describe("movePool", () => {
    it.effect("a stock's WETH pool, to $200 a share with WETH at $3,000", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.setPrice("WETH", 300_000_000_000n)

        yield* devnet.movePool(["NVDA", "WETH"], 20_000_000_000n)

        // WETH is token0: 3,000 × 10^8 / (200 × 10^18) NVDA units per wei.
        const target = 3068493539683605256287027n
        const current = yield* sqrtPriceOf(devnet.anvil, poolOf(localDeployment, "NVDA", "WETH"))
        assert.isAtMost(Number((current > target ? current - target : target - current) * 20_000n / target), ONE_BPS)
      }))
  })

  describe("alignPools", () => {
    it.effect("moves a pool pushed off its feed back to it", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.setPrice("TSLA", 40_000_000_000n)
        yield* devnet.movePool(["TSLA", "USDC"], 41_000_000_000n)

        yield* devnet.alignPools

        // USDC is token0: 10^8 / (400 × 10^6) TSLA units per USDC unit.
        const target = 39614081257132168796771975168n
        const current = yield* sqrtPriceOf(devnet.anvil, poolOf(localDeployment, "TSLA", "USDC"))
        assert.isAtMost(Number((current > target ? current - target : target - current) * 20_000n / target), ONE_BPS)
      }))
  })

  describe("setPoolDepth", () => {
    it.effect("a fifth of the depth is a fifth of the liquidity", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const pool = poolOf(localDeployment, "USDC", "AMZN")

        yield* devnet.setPoolDepth(["USDC", "AMZN"], 50_000_000_000n)
        const deep = yield* liquidityOf(devnet.anvil, pool)
        yield* devnet.setPoolDepth(["USDC", "AMZN"], 10_000_000_000n)
        const shallow = yield* liquidityOf(devnet.anvil, pool)

        assert.strictEqual(Math.round(Number(deep) / Number(shallow)), 5)
      }))

    it.effect("0 empties the pool", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet

        yield* devnet.setPoolDepth(["USDC", "INTC"], 0n)
        const empty = yield* liquidityOf(devnet.anvil, poolOf(localDeployment, "USDC", "INTC"))
        yield* devnet.setPoolDepth(["USDC", "INTC"], 50_000_000_000n)

        assert.strictEqual(empty, 0n)
      }))
  })
})
