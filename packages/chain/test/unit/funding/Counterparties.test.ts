import { baseDeployment } from "@bluechip/chain/deployments/Base"
import { sepoliaDeployment } from "@bluechip/chain/deployments/SepoliaDeployment"
import { isOwnCounterparty } from "@bluechip/chain/funding/Counterparties"
import { assert, describe, it } from "@effect/vitest"

describe("isOwnCounterparty", () => {
  it.each([
    { name: "the exchange's router", deployment: baseDeployment, address: baseDeployment.exchange.router, own: true },
    {
      name: "a stock's USDC pool, in lower case",
      deployment: baseDeployment,
      address: baseDeployment.stocks[0]!.pool!.address.toLowerCase() as `0x${string}`,
      own: true
    },
    {
      name: "WETH's USDC pool",
      deployment: baseDeployment,
      address: baseDeployment.hopTokens.weth.usdcPool.address,
      own: true
    },
    {
      name: "Kyber's router",
      deployment: baseDeployment,
      address: baseDeployment.aggregators.kyber!.router,
      own: true
    },
    {
      name: "0x's settler",
      deployment: baseDeployment,
      address: baseDeployment.aggregators.zeroEx!.settler,
      own: true
    },
    {
      name: "Circle's paymaster",
      deployment: baseDeployment,
      address: baseDeployment.gas.circlePaymaster!,
      own: true
    },
    { name: "paper's operator", deployment: sepoliaDeployment, address: sepoliaDeployment.paper!.operator, own: true },
    {
      name: "an exchange's wallet",
      deployment: baseDeployment,
      address: "0x3304E22DDaa22bCdC5fCa2269b418046aE7b566A" as const,
      own: false
    }
  ])("$name", ({ deployment, address, own }) => {
    assert.strictEqual(isOwnCounterparty(deployment, address), own)
  })
})
