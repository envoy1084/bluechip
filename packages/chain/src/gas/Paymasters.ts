/**
 * What an operation carries for who pays its gas (the domain's `payerFor` decides): nothing when bluechip sponsors it
 * (Alchemy's bundler sponsors through its Gas Manager policy, configured on the bundler, not in the operation), or
 * Circle's paymaster with a permit of the account's USDC (Namera's `Paymaster.circle`, at most `MAX_GAS_PERMIT`).
 *
 * @since 0.0.0
 */
import type { Payer } from "@bluechip/domain/gas/Gas"
import * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import type { SmartAccount } from "viem/account-abstraction"
import type { Deployment } from "../Deployment.ts"
import { MAX_GAS_PERMIT } from "../policies/Session.ts"

/**
 * Whether the account can pay gas in USDC on `deployment`: Circle's paymaster takes only Circle's USDC, so paper's
 * test USDC can't.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const paysInUsdc = (deployment: Deployment): boolean => deployment.gas.circlePaymaster !== null

/**
 * The paymaster an operation paid by `payer` goes with on `deployment` (`undefined`: none, the bundler sponsors).
 * `account` signs Circle's permit when the bundler client isn't built by one of Namera's bundler helpers.
 * Experimental, as Namera's paymasters are.
 *
 * @stability experimental
 * @category paymasters
 * @since 0.0.0
 */
export const paymasterFor = (
  deployment: Deployment,
  payer: Payer,
  account?: SmartAccount | undefined
): Paymaster.Paymaster | undefined => {
  if (payer === "sponsored") return undefined
  if (!paysInUsdc(deployment)) throw new Error(`${deployment.network} has no USDC paymaster`)
  return Paymaster.circle({ token: "USDC", maxAmount: MAX_GAS_PERMIT, account: account as never })
}
