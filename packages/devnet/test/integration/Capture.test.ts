import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { currentContracts } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { tokenOf } from "@bluechip/chain/market/Calls"
import { gasPriceOracleAbi } from "@bluechip/chain/market/L1Fee"
import { quoteExactIn } from "@bluechip/chain/market/Quotes"
import { catalogOf } from "@bluechip/chain/policies/CatalogConfig"
import { catalogsAbi } from "@bluechip/chain/policies/Deployed"
import { decimalsOf } from "@bluechip/chain/Units"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { poolsOf } from "@bluechip/devnet/Pools"
import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { decodeFunctionResult, encodeFunctionData } from "viem"

// What the captured state holds, read on this worker's devnet.
layer(DevnetTest.layer)("the captured devnet", (it) => {
  it.effect("every contract bluechip uses has code at its address on Base", () =>
    Effect.gen(function*() {
      const { anvil } = yield* Devnet
      const deployment = yield* ChainDeployment
      const addresses = {
        ...currentContracts(deployment),
        kyber: deployment.aggregators.kyber!.router,
        allowanceHolder: deployment.aggregators.zeroEx!.allowanceHolder,
        settler: deployment.aggregators.zeroEx!.settler,
        circlePaymaster: deployment.gas.circlePaymaster!,
        gasPriceOracle: deployment.gas.gasPriceOracle,
        weth: deployment.hopTokens.weth.token,
        cbBtc: deployment.hopTokens.cbBtc.token
      }

      const missing = yield* Effect.filter(Object.entries(addresses), ([, address]) =>
        Effect.map(
          anvil.use("eth_getCode", (client) => client.getCode({ address })),
          (code) => code === undefined || code === "0x"
        ))

      assert.deepStrictEqual(missing.map(([name]) => name), [])
    }))

  it.effect("Base's catalog is published where its bytes say", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment

      const published = yield* chain.use("Catalogs.isCatalog", (client) =>
        client.readContract({
          address: currentContracts(deployment).catalogs,
          abi: catalogsAbi,
          functionName: "isCatalog",
          args: [catalogOf(deployment)]
        }))

      assert.isTrue(published)
    }))

  it.effect.each(poolsOf(localDeployment))(
    "the $tokens pool quotes a swap of a hundredth of its first token",
    (pool) =>
      Effect.gen(function*() {
        const chain = yield* ChainClient

        const out = yield* quoteExactIn(chain, {
          pool: pool.address,
          tokenIn: tokenOf(localDeployment, pool.tokens[0]),
          amountIn: 10n ** BigInt(decimalsOf(localDeployment, pool.tokens[0]) - 2)
        })

        assert.isAbove(Number(out), 0)
      })
  )

  it.effect("Base's L1 fee oracle prices an operation's data", () =>
    Effect.gen(function*() {
      const { anvil } = yield* Devnet
      const data = yield* anvil.call({
        to: localDeployment.gas.gasPriceOracle,
        data: encodeFunctionData({ abi: gasPriceOracleAbi, functionName: "getL1Fee", args: ["0x1234"] })
      })

      assert.isAbove(Number(decodeFunctionResult({ abi: gasPriceOracleAbi, functionName: "getL1Fee", data })), 0)
    }))
})
