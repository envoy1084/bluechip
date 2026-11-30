// Events and users for tests of the event log and what reads it: each test makes its own user, so it reads back only
// its own events from the shared log.
import { DomainEvent } from "@bluechip/domain/events/Catalog"
import { IntentId, TradeId, TransferId, UserId } from "@bluechip/domain/Ids"
import { typeid } from "typeid-js"

/** A user no other test has. */
export const newUser = (): UserId => UserId.make(typeid("user").toString())

/** A deposit of `amount` USDC units. */
export const deposit = (amount: bigint) =>
  DomainEvent.cases.DepositReceived.make({ asset: "USDC", amount, txHash: `0x${"ab".repeat(32)}` })

/** An intent settled into a new trade. */
export const settled = (tradeId: TradeId = TradeId.make(typeid("trade").toString())) =>
  DomainEvent.cases.IntentSettled.make({
    intentId: IntentId.make(typeid("intent").toString()),
    tradeId,
    amountIn: 100_000_000n,
    amountOut: 55_000_000n,
    gasUsd: 0.01
  })

/** A withdrawal sent, of a new transfer. */
export const withdrawn = (transferId: TransferId = TransferId.make(typeid("transfer").toString())) =>
  DomainEvent.cases.WithdrawalSent.make({
    transferId,
    asset: "USDC",
    amount: 25_000_000n,
    userOpHash: `0x${"cd".repeat(32)}`
  })

/** No owner's account: the tests' users have none. */
export const ownedBy = (userId: UserId) => ({ userId, account: null })
