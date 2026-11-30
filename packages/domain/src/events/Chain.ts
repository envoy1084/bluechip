/**
 * What the chain did to an account, as bluechip watched it: tokens moving in or out, its own operations included in a
 * block, its recovery policy's every step, and any of those undone by a reorganisation.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Address, EventId } from "../Ids.ts"
import { Asset } from "../policies/Rebalance.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const ChainEvents = {
  TransferSeen: {
    asset: Asset,
    direction: Schema.Literals(["in", "out"]),
    counterparty: Address,
    amount: Schema.BigInt,
    txHash: Schema.String,
    blockNumber: Schema.BigInt,
    logIndex: Schema.Int
  },
  UserOperationIncluded: {
    userOpHash: Schema.String,
    nonceKey: Schema.BigInt,
    nonceSequence: Schema.BigInt,
    success: Schema.Boolean,
    actualGasUsed: Schema.BigInt,
    actualGasCost: Schema.BigInt,
    /** The bundle's price per gas, in wei. */
    effectiveGasPrice: Schema.BigInt,
    /** The bundle's L1 data fee, in wei, as the transaction receipt reports it (0 where there is none). */
    l1Fee: Schema.BigInt,
    /** The operation's packed size and the bundle's calldata size, in bytes: its share of the L1 fee. */
    operationBytes: Schema.Int,
    bundleBytes: Schema.Int,
    txHash: Schema.String,
    blockNumber: Schema.BigInt
  },
  RecoveryOnchain: {
    kind: Schema.Literals(["requested", "cancelled", "used"]),
    callHash: Schema.String,
    txHash: Schema.String,
    blockNumber: Schema.BigInt
  },
  ChainFactReverted: { eventId: EventId, txHash: Schema.String, reason: Schema.Literal("reorg") }
}
