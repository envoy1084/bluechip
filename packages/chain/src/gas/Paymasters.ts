/**
 * What an operation carries for who pays its gas (the domain's `payerFor` decides): nothing when bluechip sponsors it
 * (Alchemy's bundler sponsors through its Gas Manager policy, configured on the bundler, not in the operation), or
 * Circle's paymaster with a permit of the account's USDC (Namera's `Paymaster.circle`, at most `MAX_GAS_PERMIT`).
 *
 * @since 0.0.0
 */
import type { Payer } from "@bluechip/domain/gas/Gas"
import * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import { type Address, erc20Abi, type Hex, isAddressEqual, type Log, parseEventLogs } from "viem"
import { entryPoint07Abi, type SmartAccount } from "viem/account-abstraction"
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
 * The USDC Circle's paymaster took from `account` for the operation `userOpHash`, in the chain's units, read from its
 * bundle transaction's logs: Circle takes its charge while the bundle validates, before any operation runs (so not in
 * the bundler's logs of the operation), and sends any change back after the operation runs. The account's operations
 * paid through it are validated in the order they run, so the n-th charge before `BeforeExecution` is the n-th of
 * them; its change is what the paymaster sent the account between the operation before's `UserOperationEvent` and its
 * own. `null` when the operation wasn't paid through Circle's paymaster.
 *
 * @stability unstable
 * @category paymasters
 * @since 0.0.0
 */
export const circleUsdcOf = (
  logs: ReadonlyArray<Log>,
  userOpHash: Hex,
  parties: { readonly usdc: Address; readonly paymaster: Address; readonly account: Address }
): bigint | null => {
  const events = parseEventLogs({ abi: entryPoint07Abi, logs: [...logs], strict: false })
  const ran = events.flatMap((event) => event.eventName === "UserOperationEvent" ? [event] : [])
  const own = ran.findIndex((event) => event.args.userOpHash?.toLowerCase() === userOpHash.toLowerCase())
  if (own === -1) return null
  const operation = ran[own]!
  if (operation.args.paymaster === undefined || !isAddressEqual(operation.args.paymaster, parties.paymaster)) {
    return null
  }

  const position = (log: Log) => log.logIndex ?? -1
  const execution = events.find((event) => event.eventName === "BeforeExecution")
  const runsFrom = execution === undefined ? position(ran[0]!) : position(execution)
  const paidThrough = ran.filter((event) =>
    event.args.sender !== undefined && isAddressEqual(event.args.sender, parties.account) &&
    event.args.paymaster !== undefined && isAddressEqual(event.args.paymaster, parties.paymaster)
  )
  const nth = paidThrough.findIndex((event) => event === operation)
  const after = own === 0 ? runsFrom : position(ran[own - 1]!)

  const transfers = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: [...logs], strict: false })
    .filter((transfer) => isAddressEqual(transfer.address, parties.usdc))
  const charges = transfers.filter((transfer) =>
    position(transfer) < runsFrom && transfer.args.from !== undefined && transfer.args.to !== undefined &&
    isAddressEqual(transfer.args.from, parties.account) && isAddressEqual(transfer.args.to, parties.paymaster)
  )
  const charge = charges[nth]?.args.value
  if (charge === undefined) return null

  const change = transfers.filter((transfer) =>
    position(transfer) > after && position(transfer) < position(operation) &&
    transfer.args.from !== undefined && transfer.args.to !== undefined &&
    isAddressEqual(transfer.args.from, parties.paymaster) && isAddressEqual(transfer.args.to, parties.account)
  ).reduce((total, transfer) => total + (transfer.args.value ?? BigInt(0)), BigInt(0))
  return charge - change
}
