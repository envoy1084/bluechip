/**
 * Money moving in and out of the account, as the chain says: deposits, withdrawals, and balances the ledger can't
 * explain.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Address, TransferId } from "../Ids.ts"
import { Asset } from "../policies/Rebalance.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const MoneyEvents = {
  /** USDC from outside bluechip; `from` and `logIndex` since the chain watch (phase 10). */
  DepositReceived: {
    asset: Asset,
    amount: Schema.BigInt,
    txHash: Schema.String,
    from: Schema.optional(Address),
    logIndex: Schema.optional(Schema.Int)
  },
  WithdrawalSent: { transferId: TransferId, asset: Asset, amount: Schema.BigInt, userOpHash: Schema.String },
  WithdrawalConfirmed: { transferId: TransferId, txHash: Schema.String },
  WithdrawalFailed: { transferId: TransferId, reason: Schema.String },
  /** The adjustment the ledger booked for it (`adjustmentId`, its `reason` and `amount`) since phase 15. */
  BalanceUnexplained: {
    asset: Asset,
    onChain: Schema.BigInt,
    ledger: Schema.BigInt,
    adjustmentId: Schema.optional(Schema.String),
    reason: Schema.optional(Schema.Literals(["opening", "transferIn", "transferOut", "unexplained"])),
    amount: Schema.optional(Schema.BigInt)
  }
}
