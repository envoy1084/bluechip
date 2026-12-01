/**
 * KyberSwap's and 0x's calls, read at their outer layer as their venue adapters read them (`KyberCalls`,
 * `ZeroExCalls`): who is paid, the tokens, the amount, the minimum out, and nothing an agent may not set (fees, a
 * permit, Kyber's flags that act on the swap; for 0x, its Settler and slippage terms). A route that fails here is a
 * rejected candidate, so the planner never builds an operation the policy would refuse; the policy still decides.
 *
 * @since 0.0.0
 */
import type { Rejection } from "@bluechip/domain/trading/Route"
import * as Result from "effect/Result"
import { type Address, decodeFunctionData, type Hex, isAddressEqual, parseAbi, zeroAddress } from "viem"
import type { Deployment } from "../Deployment.ts"

/**
 * KyberSwap's `MetaAggregationRouterV2.swap`.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const kyberRouterAbi = parseAbi([
  "struct SwapDescriptionV2 { address srcToken; address dstToken; address[] srcReceivers; uint256[] srcAmounts; address[] feeReceivers; uint256[] feeAmounts; address dstReceiver; uint256 amount; uint256 minReturnAmount; uint256 flags; bytes permit; }",
  "struct SwapExecutionParams { address callTarget; address approveTarget; bytes targetData; SwapDescriptionV2 desc; bytes clientData; }",
  "function swap(SwapExecutionParams execution) payable returns (uint256 returnAmount, uint256 gasUsed)"
])

/**
 * 0x's `AllowanceHolder.exec` and its Settler's `execute`.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const zeroExAbi = parseAbi([
  "function exec(address operator, address token, uint256 amount, address target, bytes data) payable returns (bytes result)",
  "struct AllowedSlippage { address recipient; address buyToken; uint256 minAmountOut; }",
  "function execute(AllowedSlippage slippage, bytes[] actions, bytes32 zid) payable returns (bool)"
])

/**
 * The Kyber flags the router acts on, which an agent's swap may not set (`KyberCalls.FORBIDDEN_FLAGS`).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const KYBER_FORBIDDEN_FLAGS = BigInt(0x1df)

/**
 * The trade a route must make: its tokens, input, and the account it pays.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Expected {
  readonly tokenIn: Address
  readonly tokenOut: Address
  readonly amountIn: bigint
  readonly account: Address
}

/**
 * Whether Kyber's built route `data` makes the trade `expected` the way `KyberVenue` lets it.
 *
 * @stability unstable
 * @category checks
 * @since 0.0.0
 */
export const checkKyberRoute = (data: Hex, expected: Expected): Result.Result<void, Rejection> => {
  let desc
  try {
    desc = decodeFunctionData({ abi: kyberRouterAbi, data }).args[0].desc
  } catch {
    return Result.fail("notAllowed")
  }
  const paysAccount = isAddressEqual(desc.dstReceiver, expected.account) ||
    isAddressEqual(desc.dstReceiver, zeroAddress)
  const plain = desc.feeReceivers.length === 0 && desc.feeAmounts.length === 0 && desc.permit === "0x" &&
    (desc.flags & KYBER_FORBIDDEN_FLAGS) === BigInt(0)
  const sameTrade = isAddressEqual(desc.srcToken, expected.tokenIn) &&
    isAddressEqual(desc.dstToken, expected.tokenOut) &&
    desc.amount === expected.amountIn && desc.minReturnAmount > BigInt(0)
  return paysAccount && plain && sameTrade ? Result.void : Result.fail("notAllowed")
}

/**
 * Whether 0x's quote `data` (`AllowanceHolder.exec`) makes the trade `expected` through the Settler `deployment` lists,
 * against its slippage terms (a route whose actions pay the taker directly leaves them zero: validation can't read who
 * gets the output).
 *
 * @stability unstable
 * @category checks
 * @since 0.0.0
 */
export const checkZeroExQuote = (
  deployment: Deployment,
  data: Hex,
  expected: Expected
): Result.Result<void, Rejection> => {
  const zeroEx = deployment.aggregators.zeroEx
  if (zeroEx === null) return Result.fail("notAllowed")
  let exec
  let settlement
  try {
    exec = decodeFunctionData({ abi: zeroExAbi, data })
    if (exec.functionName !== "exec") return Result.fail("notAllowed")
    settlement = decodeFunctionData({ abi: zeroExAbi, data: exec.args[4] })
    if (settlement.functionName !== "execute") return Result.fail("notAllowed")
  } catch {
    return Result.fail("notAllowed")
  }

  const [operator, token, amount, target] = exec.args
  if (!isAddressEqual(operator, zeroEx.settler) || !isAddressEqual(target, zeroEx.settler)) {
    return Result.fail("otherSettler")
  }
  const [slippage] = settlement.args
  if (slippage.minAmountOut === BigInt(0) || isAddressEqual(slippage.recipient, zeroAddress)) {
    return Result.fail("noSlippageTerms")
  }
  const sameTrade = isAddressEqual(token, expected.tokenIn) && amount === expected.amountIn &&
    isAddressEqual(slippage.buyToken, expected.tokenOut) && isAddressEqual(slippage.recipient, expected.account)
  return sameTrade ? Result.void : Result.fail("notAllowed")
}
