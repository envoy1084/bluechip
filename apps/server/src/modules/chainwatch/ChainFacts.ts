// The chain's facts about bluechip's accounts, written once each: the fact's row in `chain_events` and its event in the
// event log, in one transaction, then the consumers woken. A fact is written only from a block that is
// `CONFIRMATIONS` deep and still the chain's, and a reorganisation that orphans one deletes its row and writes
// `ChainFactReverted`. The watch (`ChainWatch`) and our own operations' receipts (`Receipts`) both write through here.
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { isOwnCounterparty } from "@bluechip/chain/funding/Counterparties"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { Address, EventId, UserId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { and, eq } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schedule from "effect/Schedule"
import { typeid } from "typeid-js"
import { getAddress, type Hex, parseEventLogs } from "viem"
import { entryPoint07Abi } from "viem/account-abstraction"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { ChainWatchFacts, ChainWatchReverted, count } from "../../platform/telemetry/Metrics.ts"
import { accounts } from "../accounts/tables.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { chainEvents } from "./tables.ts"

/** Where a fact landed. */
export interface Landing {
  readonly blockNumber: bigint
  readonly blockHash: Hex
  readonly txHash: Hex
  readonly logIndex: number
}

/** A USDC transfer into one of the accounts, its amount in the app's units. */
export interface TransferIn extends Landing {
  readonly from: Address
  readonly to: Address
  readonly amount: bigint
}

/** A listed stock's transfer into or out of an account. */
export interface StockTransfer extends Landing {
  readonly symbol: StockSymbol
  readonly direction: "in" | "out"
  readonly account: Address
  readonly counterparty: Address
  /** In shares, the app's units. */
  readonly amount: bigint
}

/** One of `RecoveryDelayPolicy`'s events. */
export interface RecoveryLog extends Landing {
  readonly kind: "requested" | "cancelled" | "used"
  readonly account: Address
  readonly callHash: Hex
}

/** One of the accounts' operations, as its receipts tell it (its landing is its `UserOperationEvent`). */
export interface OperationFact extends Landing {
  readonly account: Address
  readonly event: Extract<DomainEvent, { readonly _tag: "UserOperationIncluded" }>
}

class AlreadyRecorded extends Data.TaggedError("AlreadyRecorded")<{}> {}

const kindOf = (event: DomainEvent): "transfer" | "userOperation" | "recovery" =>
  event._tag === "UserOperationIncluded" ? "userOperation" : event._tag === "RecoveryOnchain" ? "recovery" : "transfer"

/** Writes the chain's facts about bluechip's accounts. */
export class ChainFacts extends Context.Service<ChainFacts, {
  /**
   * The time of the block `landing` is in, once it is `CONFIRMATIONS` deep; `None` when it is no longer the chain's
   * (its facts will come again from the block that replaced it). Fails when the chain can't be read: the fact is
   * neither written nor given up on.
   */
  readonly settle: (
    landing: Pick<Landing, "blockNumber" | "blockHash">
  ) => Effect.Effect<Option.Option<DateTime.Utc>, ChainError>
  /** Records USDC into an account: `TransferSeen`, and `DepositReceived` when it came from outside bluechip. */
  readonly transferIn: (transfer: TransferIn) => Effect.Effect<boolean, ChainError>
  /**
   * Records a stock moving into or out of an account (`TransferSeen`): its own trades' fills as much as a stock sent
   * from or to outside bluechip, which reconciliation finds unexplained within a minute.
   */
  readonly stockTransfer: (transfer: StockTransfer) => Effect.Effect<boolean, ChainError>
  /** Records a step of an account's recovery. */
  readonly recovery: (log: RecoveryLog) => Effect.Effect<boolean, ChainError>
  /** Records one of the accounts' operations. */
  readonly operation: (fact: OperationFact) => Effect.Effect<boolean, ChainError>
  /** Undoes the fact at `landing` for `account`, if it was recorded: its row goes, `ChainFactReverted` stays. */
  readonly revert: (landing: Landing, account: Address) => Effect.Effect<boolean>
}>()("@bluechip/server/ChainFacts") {
  static readonly layer = Layer.effect(
    ChainFacts,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const eventLog = yield* EventLog
      const balances = yield* AccountBalances
      const confirmations = BigInt(yield* Config.Int("CONFIRMATIONS").pipe(Config.withDefault(2)))
      const { deployment } = chain

      const ownerOf = Effect.fnUntraced(function*(account: Address) {
        const [row] = yield* db.select({ userId: accounts.userId }).from(accounts)
          .where(eq(accounts.address, getAddress(account))).pipe(Effect.orDie)
        return row === undefined ? Option.none<UserId>() : Option.some(row.userId as UserId)
      })

      const settle = Effect.fn("ChainFacts.settle")(function*(landing: Pick<Landing, "blockNumber" | "blockHash">) {
        // Base makes a block every 2 seconds: a fact is deep enough within a few of them.
        yield* chain.use("read the head", (client) => client.getBlockNumber({ cacheTime: 0 })).pipe(
          Effect.repeat({
            until: (head) => head >= landing.blockNumber + confirmations,
            schedule: Schedule.spaced("1 second")
          })
        )
        const block = yield* chain.use(
          "read a block",
          (client) => client.getBlock({ blockNumber: landing.blockNumber })
        )
        if (block.hash.toLowerCase() !== landing.blockHash.toLowerCase()) return Option.none()
        return Option.some(DateTime.makeUnsafe(Number(block.timestamp) * 1000))
      })

      // Whether `account` sent an operation in the transaction: the money it got there is its own trade's.
      const isOwnOperation = Effect.fnUntraced(function*(txHash: Hex, account: Hex) {
        const receipt = yield* chain.use("read a receipt", (client) => client.getTransactionReceipt({ hash: txHash }))
        return parseEventLogs({ abi: entryPoint07Abi, eventName: "UserOperationEvent", logs: receipt.logs }).some((
          log
        ) =>
          log.address.toLowerCase() === deployment.entryPoint.toLowerCase() &&
          log.args.sender.toLowerCase() === account.toLowerCase()
        )
      })

      // The fact's row and its events, in one transaction; `false` when the row was there already.
      const write = Effect.fnUntraced(function*(options: {
        readonly userId: UserId
        readonly account: Address
        readonly landing: Landing
        readonly at: DateTime.Utc
        readonly events: readonly [DomainEvent, ...ReadonlyArray<DomainEvent>]
      }) {
        const { account, at, landing, userId } = options
        const owner = { userId, account }
        const written = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [fact, ...rest] = options.events
            const envelope = yield* eventLog.append(tx, fact, owner)
            const inserted = yield* tx.insert(chainEvents).values({
              id: typeid("chainevent").toUUID(),
              userId: userId as `user_${string}`,
              account: getAddress(account),
              kind: kindOf(fact),
              blockNumber: landing.blockNumber,
              blockHash: landing.blockHash.toLowerCase(),
              txHash: landing.txHash.toLowerCase(),
              logIndex: landing.logIndex,
              payload: fact,
              eventId: envelope.id,
              at
            }).onConflictDoNothing().returning({ id: chainEvents.id })
            if (inserted.length === 0) return yield* new AlreadyRecorded()
            for (const event of rest) yield* eventLog.append(tx, event, owner)
            return true
          })
        ).pipe(
          Effect.catchTag("AlreadyRecorded", () => Effect.succeed(false)),
          Effect.orDie
        )
        if (!written) return false

        // Before the wake, so the pages it tells to read the account's money read it afresh.
        if (kindOf(options.events[0]) === "transfer") yield* balances.invalidate(options.account as Hex)
        yield* eventLog.wake
        yield* count(ChainWatchFacts, { kind: kindOf(options.events[0]) })
        return true
      })

      const transferIn = Effect.fn("ChainFacts.transferIn")(function*(transfer: TransferIn) {
        const userId = yield* ownerOf(transfer.to)
        if (Option.isNone(userId)) return false
        const at = yield* settle(transfer)
        if (Option.isNone(at)) return false

        const from = getAddress(transfer.from) as Address
        const deposit = !isOwnCounterparty(deployment, from as Hex) &&
          !(yield* isOwnOperation(transfer.txHash, transfer.to as Hex))
        const seen: DomainEvent = {
          _tag: "TransferSeen",
          asset: "USDC",
          direction: "in",
          counterparty: from,
          amount: transfer.amount,
          txHash: transfer.txHash.toLowerCase(),
          blockNumber: transfer.blockNumber,
          logIndex: transfer.logIndex
        }
        const received: DomainEvent = {
          _tag: "DepositReceived",
          asset: "USDC",
          amount: transfer.amount,
          txHash: transfer.txHash.toLowerCase(),
          from,
          logIndex: transfer.logIndex
        }
        return yield* write({
          userId: userId.value,
          account: transfer.to,
          landing: transfer,
          at: at.value,
          events: deposit ? [seen, received] : [seen]
        })
      })

      const stockTransfer = Effect.fn("ChainFacts.stockTransfer")(function*(transfer: StockTransfer) {
        const userId = yield* ownerOf(transfer.account)
        if (Option.isNone(userId)) return false
        const at = yield* settle(transfer)
        if (Option.isNone(at)) return false
        return yield* write({
          userId: userId.value,
          account: transfer.account,
          landing: transfer,
          at: at.value,
          events: [{
            _tag: "TransferSeen",
            asset: transfer.symbol,
            direction: transfer.direction,
            counterparty: getAddress(transfer.counterparty) as Address,
            amount: transfer.amount,
            txHash: transfer.txHash.toLowerCase(),
            blockNumber: transfer.blockNumber,
            logIndex: transfer.logIndex
          }]
        })
      })

      const recovery = Effect.fn("ChainFacts.recovery")(function*(log: RecoveryLog) {
        const userId = yield* ownerOf(log.account)
        if (Option.isNone(userId)) return false
        const at = yield* settle(log)
        if (Option.isNone(at)) return false
        return yield* write({
          userId: userId.value,
          account: log.account,
          landing: log,
          at: at.value,
          events: [{
            _tag: "RecoveryOnchain",
            kind: log.kind,
            callHash: log.callHash.toLowerCase(),
            txHash: log.txHash.toLowerCase(),
            blockNumber: log.blockNumber
          }]
        })
      })

      const operation = Effect.fn("ChainFacts.operation")(function*(fact: OperationFact) {
        const userId = yield* ownerOf(fact.account)
        if (Option.isNone(userId)) return false
        const at = yield* settle(fact)
        if (Option.isNone(at)) return false
        return yield* write({
          userId: userId.value,
          account: fact.account,
          landing: fact,
          at: at.value,
          events: [fact.event]
        })
      })

      const revert = Effect.fn("ChainFacts.revert")(function*(landing: Landing, account: Address) {
        const reverted = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.delete(chainEvents).where(and(
              eq(chainEvents.txHash, landing.txHash.toLowerCase()),
              eq(chainEvents.logIndex, landing.logIndex),
              eq(chainEvents.account, getAddress(account)),
              eq(chainEvents.blockHash, landing.blockHash.toLowerCase())
            )).returning({ userId: chainEvents.userId, eventId: chainEvents.eventId, kind: chainEvents.kind })
            if (row === undefined) return undefined
            yield* eventLog.append(tx, {
              _tag: "ChainFactReverted",
              eventId: row.eventId as EventId,
              txHash: landing.txHash.toLowerCase(),
              reason: "reorg"
            }, { userId: row.userId as UserId, account: getAddress(account) as Address })
            return row.kind
          })
        ).pipe(Effect.orDie)
        if (reverted === undefined) return false

        yield* eventLog.wake
        yield* count(ChainWatchReverted, { kind: reverted })
        return true
      })

      return ChainFacts.of({ settle, transferIn, stockTransfer, recovery, operation, revert })
    })
  )
}
