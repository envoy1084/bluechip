/**
 * Who money comes from: bluechip's own machinery (the exchange, its pools, the aggregators, the paymaster, paper's
 * operator), whose transfers are trades and gas rather than deposits.
 *
 * @since 0.0.0
 */
import * as Arr from "effect/Array"
import type { Address } from "viem"
import type { Deployment } from "../Deployment.ts"

/**
 * Whether `address` is part of how bluechip trades and pays gas on `deployment`: USDC from it into an account is a
 * trade's proceeds or a refund, never a deposit.
 *
 * **Example** (The exchange's router)
 *
 * ```ts import.meta.vitest
 * import { isOwnCounterparty } from "@bluechip/chain/funding/Counterparties"
 * import { baseDeployment } from "@bluechip/chain/deployments/Base"
 *
 * isOwnCounterparty(baseDeployment, baseDeployment.exchange.router) // => true
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.0
 */
export const isOwnCounterparty = (deployment: Deployment, address: Address): boolean => {
  const own = [
    deployment.exchange.router,
    deployment.entryPoint,
    deployment.hopTokens.weth.usdcPool.address,
    deployment.hopTokens.cbBtc.usdcPool.address,
    ...deployment.stocks.flatMap((stock) =>
      Arr.filter([stock.pool, stock.hops.weth, stock.hops.cbBtc], (pool) => pool !== null).map((pool) => pool.address)
    ),
    ...(deployment.aggregators.kyber === null ? [] : [deployment.aggregators.kyber.router]),
    ...(deployment.aggregators.zeroEx === null
      ? []
      : [deployment.aggregators.zeroEx.allowanceHolder, deployment.aggregators.zeroEx.settler]),
    ...(deployment.gas.circlePaymaster === null ? [] : [deployment.gas.circlePaymaster]),
    ...(deployment.paper === null ? [] : [deployment.paper.operator])
  ]
  return own.some((candidate) => candidate.toLowerCase() === address.toLowerCase())
}
