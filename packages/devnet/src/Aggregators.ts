/**
 * Calldata for the devnet's KyberSwap and 0x stand-ins (`contracts/src/SlipstreamAggregator.sol`,
 * `SlipstreamSettler.sol`), at Kyber's and 0x's addresses: the outer call is exactly the aggregator's, as
 * its venue adapter reads it, and the route inside is legs over the devnet's pools, since the aggregators' live routes
 * can't match a captured state. What an aggregator's API would answer, for tests of trades through them.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import { kyberRouterAbi, zeroExAbi } from "@bluechip/chain/market/Aggregators"
import { encodePath, tokenOf } from "@bluechip/chain/market/Calls"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import { type Address, encodeAbiParameters, encodeFunctionData, type Hex, zeroAddress, zeroHash } from "viem"

/**
 * A swap through an aggregator: its tokens, input, least output, who is paid, and the legs it splits into (by
 * default one, straight through the pool of the two tokens).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface AggregatorSwap {
  readonly tokenIn: RouteToken
  readonly tokenOut: RouteToken
  readonly amountIn: bigint
  readonly minOut: bigint
  readonly recipient: Address
  readonly legs?: ReadonlyArray<{ readonly path: ReadonlyArray<RouteToken>; readonly amountIn: bigint }> | undefined
}

const LEG = [{ type: "tuple", components: [{ type: "bytes", name: "path" }, { type: "uint256", name: "amountIn" }] }]

const legsOf = (deployment: Deployment, swap: AggregatorSwap) =>
  (swap.legs ?? [{ path: [swap.tokenIn, swap.tokenOut], amountIn: swap.amountIn }]).map((leg) => ({
    path: encodePath(deployment, leg.path),
    amountIn: leg.amountIn
  }))

/**
 * KyberSwap's `MetaAggregationRouterV2.swap` for `swap`, as its API's `/route/build` answers it.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const kyberRoute = (deployment: Deployment, swap: AggregatorSwap): Hex =>
  encodeFunctionData({
    abi: kyberRouterAbi,
    functionName: "swap",
    args: [{
      callTarget: zeroAddress,
      approveTarget: zeroAddress,
      targetData: encodeAbiParameters([{ type: "tuple[]", components: LEG[0]!.components }], [
        legsOf(deployment, swap)
      ]),
      desc: {
        srcToken: tokenOf(deployment, swap.tokenIn),
        dstToken: tokenOf(deployment, swap.tokenOut),
        srcReceivers: [],
        srcAmounts: [],
        feeReceivers: [],
        feeAmounts: [],
        dstReceiver: swap.recipient,
        amount: swap.amountIn,
        minReturnAmount: swap.minOut,
        flags: BigInt(0),
        permit: "0x"
      },
      clientData: "0x"
    }]
  })

/**
 * 0x's `AllowanceHolder.exec` for `swap` through the deployment's Settler, against its slippage terms, as its API's
 * `/swap/allowance-holder/quote` answers it.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const zeroExQuote = (deployment: Deployment, swap: AggregatorSwap): Hex => {
  const zeroEx = deployment.aggregators.zeroEx
  if (zeroEx === null) throw new Error(`devnet: no 0x on ${deployment.network}`)
  const execute = encodeFunctionData({
    abi: zeroExAbi,
    functionName: "execute",
    args: [
      { recipient: swap.recipient, buyToken: tokenOf(deployment, swap.tokenOut), minAmountOut: swap.minOut },
      legsOf(deployment, swap).map((leg) => encodeAbiParameters(LEG, [leg])),
      zeroHash
    ]
  })
  return encodeFunctionData({
    abi: zeroExAbi,
    functionName: "exec",
    args: [zeroEx.settler, tokenOf(deployment, swap.tokenIn), swap.amountIn, zeroEx.settler, execute]
  })
}
