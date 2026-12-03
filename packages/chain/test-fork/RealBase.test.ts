// The facts the devnet copies from Base, checked against a fork of Base (`pnpm dev --fork` runs one at
// localhost:8545). Run with `pnpm test:fork`; not part of `pnpm check`.
import { aggregatorAbi } from "@bluechip/chain/Abis"
import { ChainClient } from "@bluechip/chain/ChainClient"
import { baseDeployment } from "@bluechip/chain/deployments/Base"
import { poolBetween, tokenOf } from "@bluechip/chain/market/Calls"
import { gasPriceOracleAbi } from "@bluechip/chain/market/L1Fee"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { erc20Abi, isAddressEqual, parseAbi } from "viem"

const poolAbi = parseAbi([
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function tickSpacing() view returns (int24)",
  "function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)"
])
const circleAbi = parseAbi(["function token() view returns (address)", "function oracle() view returns (address)"])

// Every pair of tokens Base's deployment lists a pool for: each stock against USDC, WETH and cbBTC, and the hop
// tokens against USDC.
const pairs: ReadonlyArray<readonly [RouteToken, RouteToken]> = [
  ["USDC", "WETH"],
  ["USDC", "cbBTC"],
  ...baseDeployment.stocks.flatMap((stock) =>
    (["USDC", "WETH", "cbBTC"] as const).flatMap((other) =>
      poolBetween(baseDeployment, stock.symbol as RouteToken, other) === null
        ? []
        : [[stock.symbol as RouteToken, other] as const]
    )
  )
]

layer(Layer.succeed(ChainClient, ChainClient.make("local", "http://localhost:8545")), { timeout: "120 seconds" })(
  "Base",
  (it) => {
    it.effect.each(pairs)(
      "the %s/%s pool is the factory's, of those two tokens at its spacing",
      ([a, b]) =>
        Effect.gen(function*() {
          const chain = yield* ChainClient
          const pool = poolBetween(baseDeployment, a, b)!

          const read = yield* chain.use("read the pool", (client) =>
            Promise.all([
              client.readContract({ address: pool.address, abi: poolAbi, functionName: "token0" }),
              client.readContract({ address: pool.address, abi: poolAbi, functionName: "token1" }),
              client.readContract({ address: pool.address, abi: poolAbi, functionName: "tickSpacing" }),
              client.readContract({
                address: baseDeployment.exchange.factory,
                abi: poolAbi,
                functionName: "getPool",
                args: [tokenOf(baseDeployment, a), tokenOf(baseDeployment, b), pool.tickSpacing]
              })
            ]))

          const [token0, token1, tickSpacing, listed] = read
          const tokens = [tokenOf(baseDeployment, a), tokenOf(baseDeployment, b)]
          assert.isTrue(tokens.some((token) => isAddressEqual(token, token0)))
          assert.isTrue(tokens.some((token) => isAddressEqual(token, token1)))
          assert.strictEqual(tickSpacing, pool.tickSpacing)
          assert.isTrue(isAddressEqual(listed, pool.address))
        })
    )

    it.effect("the hop tokens' feeds are Chainlink's ETH / USD and cbBTC / USD, with 8 decimals", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const { cbBtc, weth } = baseDeployment.hopTokens

        const read = yield* chain.use(
          "read the feeds",
          (client) =>
            Promise.all([weth.feed, cbBtc.feed].flatMap((feed) => [
              client.readContract({ address: feed, abi: aggregatorAbi, functionName: "description" }),
              client.readContract({ address: feed, abi: aggregatorAbi, functionName: "decimals" })
            ]))
        )

        assert.deepStrictEqual(read, ["ETH / USD", weth.feedDecimals, "cbBTC / USD", cbBtc.feedDecimals])
      }))

    // bluechip scales every amount and price between the chain's decimals and its own by what the deployment says.
    it.effect.each(baseDeployment.stocks.map((stock) => [stock.symbol, stock] as const))(
      "%s's token and feed have the decimals the deployment says",
      ([, stock]) =>
        Effect.gen(function*() {
          const chain = yield* ChainClient
          const feed = "chainlink" in stock.price ? stock.price : undefined
          assert.isDefined(feed)
          const read = yield* chain.use("read the stock's decimals", (client) =>
            Promise.all([
              client.readContract({ address: stock.token, abi: erc20Abi, functionName: "decimals" }),
              client.readContract({ address: feed.chainlink, abi: aggregatorAbi, functionName: "decimals" })
            ]))

          assert.deepStrictEqual(read, [stock.decimals, feed.decimals])
        })
    )

    it.effect("USDC and the hop tokens have the decimals the deployment says", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const { cbBtc, weth } = baseDeployment.hopTokens

        const read = yield* chain.use("read the tokens' decimals", (client) =>
          Promise.all([baseDeployment.usdc, weth.token, cbBtc.token].map((token) =>
            client.readContract({ address: token, abi: erc20Abi, functionName: "decimals" })
          )))

        assert.deepStrictEqual(read, [baseDeployment.usdcDecimals, weth.decimals, cbBtc.decimals])
      }))

    it.effect("WETH has 18 decimals and cbBTC 8", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const read = yield* chain.use("read the hop tokens", (client) =>
          Promise.all([baseDeployment.hopTokens.weth.token, baseDeployment.hopTokens.cbBtc.token].map((address) =>
            client.readContract({ address, abi: erc20Abi, functionName: "decimals" })
          )))

        assert.deepStrictEqual(read, [18, 8])
      }))

    it.effect("every venue has code: MetaDEX's router and quoter, Kyber's router, 0x's holder and Settler", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const venues = {
          router: baseDeployment.exchange.router,
          quoter: baseDeployment.exchange.quoter,
          kyber: baseDeployment.aggregators.kyber!.router,
          allowanceHolder: baseDeployment.aggregators.zeroEx!.allowanceHolder,
          settler: baseDeployment.aggregators.zeroEx!.settler
        }

        const codes = yield* chain.use(
          "read the venues",
          (client) => Promise.all(Object.values(venues).map((address) => client.getCode({ address })))
        )

        assert.deepStrictEqual(
          Object.keys(venues).filter((_, index) => codes[index] === undefined || codes[index] === "0x"),
          []
        )
      }))

    it.effect("Circle's paymaster takes USDC, priced by ETH / USD", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const paymaster = baseDeployment.gas.circlePaymaster!

        const [token, oracle] = yield* chain.use("read Circle's paymaster", (client) =>
          Promise.all([
            client.readContract({ address: paymaster, abi: circleAbi, functionName: "token" }),
            client.readContract({ address: paymaster, abi: circleAbi, functionName: "oracle" })
          ]))

        assert.isTrue(isAddressEqual(token, baseDeployment.usdc))
        assert.isTrue(isAddressEqual(oracle, baseDeployment.hopTokens.weth.feed))
      }))

    it.effect("Base's GasPriceOracle prices an operation's data", () =>
      Effect.gen(function*() {
        const chain = yield* ChainClient
        const fee = yield* chain.use("read the L1 fee", (client) =>
          client.readContract({
            address: baseDeployment.gas.gasPriceOracle,
            abi: gasPriceOracleAbi,
            functionName: "getL1Fee",
            args: ["0x1234"]
          }))

        assert.isAbove(Number(fee), 0)
      }))
  }
)
