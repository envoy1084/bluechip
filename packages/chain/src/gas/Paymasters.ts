/**
 * What an operation carries for who pays its gas (the domain's `payerFor` decides): nothing when bluechip sponsors it
 * (Alchemy's bundler sponsors through its Gas Manager policy, configured on the bundler, not in the operation), or
 * Circle's paymaster with a permit of the account's USDC (Namera's `Paymaster.circle`, at most `MAX_GAS_PERMIT`).
 *
 * @since 0.0.0
 */
import type { Payer } from "@bluechip/domain/gas/Gas"
import * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import { type Address, erc20Abi, isAddressEqual, type Log, parseEventLogs } from "viem"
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
 * The paymaster an operation paid by `payer` goes with on `deployment` (`undefined`: none, the bundler sponsors or the
 * account pays in ETH).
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
  if (payer !== "usdc") return undefined
  if (!paysInUsdc(deployment)) throw new Error(`${deployment.network} has no USDC paymaster`)
  return Paymaster.circle({ token: "USDC", maxAmount: MAX_GAS_PERMIT, account: account as never })
}

/**
 * The USDC Circle's paymaster took from `account` for one operation, in the chain's units, read from its logs: what
 * the account sent the paymaster, less anything sent back; `null` when nothing went to it (the operation wasn't paid
 * through it).
 *
 * @stability unstable
 * @category paymasters
 * @since 0.0.0
 */
export const circleUsdcOf = (
  logs: ReadonlyArray<Log>,
  parties: { readonly usdc: Address; readonly paymaster: Address; readonly account: Address }
): bigint | null => {
  let sent = BigInt(0)
  let returned = BigInt(0)
  let paid = false
  for (const transfer of parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: [...logs], strict: false })) {
    if (!isAddressEqual(transfer.address, parties.usdc)) continue
    const { from, to, value } = transfer.args
    if (from === undefined || to === undefined || value === undefined) continue
    if (isAddressEqual(from, parties.account) && isAddressEqual(to, parties.paymaster)) {
      sent += value
      paid = true
    }
    if (isAddressEqual(from, parties.paymaster) && isAddressEqual(to, parties.account)) returned += value
  }
  return paid ? sent - returned : null
}
