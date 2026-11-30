// Receipts of the accounts' own operations, read by their hashes rather than watched: the bundler's receipt once it
// lands, then the bundle's transaction for its price per gas, its L1 fee and its calldata, so each operation's share
// of the L1 fee is known. Each becomes one `UserOperationIncluded`, written through `ChainFacts` (once, however often
// it is asked for).
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainError } from "@bluechip/chain/ChainError"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import { costWei } from "@bluechip/domain/gas/Costs"
import type { Address } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import {
  decodeFunctionData,
  encodeAbiParameters,
  getAddress,
  type Hex,
  parseAbiParameters,
  parseEventLogs,
  size
} from "viem"
import { entryPoint07Abi } from "viem/account-abstraction"
import { Namera } from "../../platform/namera/Namera.ts"
import { type Receipt, toReceipt } from "../signing/OwnerOperations.ts"
import { ChainFacts } from "./ChainFacts.ts"

type UserOperationIncluded = Extract<DomainEvent, { readonly _tag: "UserOperationIncluded" }>

const packedOperation = parseAbiParameters(
  "(address sender, uint256 nonce, bytes initCode, bytes callData, bytes32 accountGasLimits, uint256 preVerificationGas, bytes32 gasFees, bytes paymasterAndData, bytes signature)"
)

const SEQUENCE_BITS = BigInt(64)
const SEQUENCE_MASK = (BigInt(1) << SEQUENCE_BITS) - BigInt(1)

/** The accounts' own operations, once they land. */
export class Receipts extends Context.Service<Receipts, {
  /**
   * Waits for the operation `userOpHash` to land (two minutes at most), records it once it is `CONFIRMATIONS` deep,
   * and returns what it cost. A failed operation is recorded too, as `success: false`.
   */
  readonly await: (userOpHash: Hex) => Effect.Effect<
    { readonly included: UserOperationIncluded; readonly receipt: Receipt },
    ChainError
  >
}>()("@bluechip/server/Receipts") {
  static readonly layer = Layer.effect(
    Receipts,
    Effect.gen(function*() {
      const namera = yield* Namera
      const chain = yield* ChainClient
      const facts = yield* ChainFacts

      const await_ = Effect.fn("Receipts.await")(function*(userOpHash: Hex) {
        yield* Effect.annotateCurrentSpan("user_op.hash", userOpHash)
        const operation = yield* Effect.tryPromise({
          try: () => namera.bundler.waitForUserOperationReceipt({ hash: userOpHash, timeout: 120_000 }),
          catch: (cause) => new ChainError({ operation: "waiting for an operation's receipt", cause })
        })
        const txHash = operation.receipt.transactionHash
        const [receipt, transaction] = yield* Effect.all([
          chain.use("read a receipt", (client) => client.getTransactionReceipt({ hash: txHash })),
          chain.use("read a transaction", (client) => client.getTransaction({ hash: txHash }))
        ], { concurrency: 2 })

        const included = parseEventLogs({ abi: entryPoint07Abi, eventName: "UserOperationEvent", logs: receipt.logs })
          .find((log) => log.args.userOpHash.toLowerCase() === userOpHash.toLowerCase())
        if (included === undefined) {
          return yield* new ChainError({ operation: "reading an operation's receipt", cause: "no UserOperationEvent" })
        }

        // The operation's own bytes in the bundle: its share of the L1 fee is its share of the calldata.
        const { args } = decodeFunctionData({ abi: entryPoint07Abi, data: transaction.input })
        const ops = args[0] as ReadonlyArray<{ readonly sender: Hex; readonly nonce: bigint }>
        const op = ops.find((candidate) =>
          candidate.sender.toLowerCase() === operation.sender.toLowerCase() && candidate.nonce === operation.nonce
        )
        const operationBytes = op === undefined ? 0 : size(encodeAbiParameters(packedOperation, [op as never]))

        const event: UserOperationIncluded = {
          _tag: "UserOperationIncluded",
          userOpHash: userOpHash.toLowerCase(),
          nonceKey: operation.nonce >> SEQUENCE_BITS,
          nonceSequence: operation.nonce & SEQUENCE_MASK,
          success: operation.success,
          actualGasUsed: operation.actualGasUsed,
          actualGasCost: operation.actualGasCost,
          effectiveGasPrice: receipt.effectiveGasPrice,
          l1Fee: (receipt as { readonly l1Fee?: bigint | null }).l1Fee ?? BigInt(0),
          operationBytes,
          bundleBytes: size(transaction.input),
          txHash: txHash.toLowerCase(),
          blockNumber: receipt.blockNumber
        }
        yield* facts.operation({
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          txHash,
          logIndex: included.logIndex,
          account: getAddress(operation.sender) as Address,
          event
        })
        // What it cost the account, or bluechip: under bundler sponsorship the account paid nothing, so its gas is
        // priced from the bundle.
        const wei = costWei({
          ...event,
          payer: operation.actualGasCost === BigInt(0) ? "sponsored" : "usdc"
        })
        return { included: event, receipt: { ...toReceipt(operation), gas: { ...toReceipt(operation).gas, wei } } }
      })

      return Receipts.of({ await: await_ })
    })
  )
}
