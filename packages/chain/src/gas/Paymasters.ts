/**
 * What an operation carries for who pays its gas (the domain's `payerFor` decides): nothing when bluechip sponsors it
 * (Alchemy's bundler sponsors through its Gas Manager policy, configured on the bundler, not in the operation), or
 * Circle's paymaster with a permit of the account's USDC (Namera's `Paymaster.circle`, at most `MAX_GAS_PERMIT`).
 *
 * @since 0.0.0
 */
import type { Payer } from "@bluechip/domain/gas/Gas"
import * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import type { GetPaymasterDataReturnType, GetPaymasterStubDataReturnType, SmartAccount } from "viem/account-abstraction"
import type { Deployment } from "../Deployment.ts"
import { MAX_GAS_PERMIT } from "../policies/Session.ts"

/**
 * The verification gas Circle's paymaster is given. Namera's helper gives it 200,000, enough for an owner's permit
 * but not an agent's: Smart Sessions checks the permit's ERC-1271 signature against the session's policies, about
 * 218,000 gas on the devnet. A limit's unused gas is refunded, so the margin costs nothing.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const CIRCLE_VERIFICATION_GAS = BigInt(300_000)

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
  const circle = Paymaster.circle({ token: "USDC", maxAmount: MAX_GAS_PERMIT, account: account as never })
  return {
    ...circle,
    getPaymasterStubData: async (parameters) =>
      ({
        ...(await circle.getPaymasterStubData(parameters)),
        paymasterVerificationGasLimit: CIRCLE_VERIFICATION_GAS
      }) as GetPaymasterStubDataReturnType,
    getPaymasterData: async (parameters) =>
      ({
        ...(await circle.getPaymasterData(parameters)),
        paymasterVerificationGasLimit: CIRCLE_VERIFICATION_GAS
      }) as GetPaymasterDataReturnType
  }
}
