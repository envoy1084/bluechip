import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { currentContracts } from "@bluechip/chain/Deployment"
import { assert, describe, it } from "@effect/vitest"

describe("deployments", () => {
  it.each(["base", "sepolia"] as const)("%s lists no address twice", (network) => {
    const deployment = deploymentOf(network)
    const addresses = [
      deployment.usdc,
      deployment.exchange.factory,
      deployment.exchange.router,
      deployment.exchange.quoter,
      ...Object.values(currentContracts(deployment)),
      ...[deployment.hopTokens.weth, deployment.hopTokens.cbBtc].flatMap((hop) => [hop.token, hop.usdcPool.address]),
      ...deployment.stocks.flatMap((stock) => [
        stock.token,
        "chainlink" in stock.price ? stock.price.chainlink : stock.price.source,
        ...[stock.pool, stock.hops.weth, stock.hops.cbBtc].flatMap((pool) => pool === null ? [] : [pool.address])
      ])
    ].map((address) => address.toLowerCase())

    const repeated = addresses.filter((address, index) => addresses.indexOf(address) !== index)

    assert.deepStrictEqual(repeated, [])
  })

  it("Base's hop pools: NVDA and GOOGL through WETH, MSTR through cbBTC", () => {
    const hops = deploymentOf("base").stocks.flatMap((stock) => [
      ...(stock.hops.weth === null ? [] : [`${stock.symbol}/WETH`]),
      ...(stock.hops.cbBtc === null ? [] : [`${stock.symbol}/cbBTC`])
    ])

    assert.deepStrictEqual(hops, ["GOOGL/WETH", "MSTR/cbBTC", "NVDA/WETH"])
  })

  it("paper lists the same stocks as Base, in the same order", () => {
    assert.deepStrictEqual(
      deploymentOf("sepolia").stocks.map((stock) => stock.symbol),
      deploymentOf("base").stocks.map((stock) => stock.symbol)
    )
  })
})
