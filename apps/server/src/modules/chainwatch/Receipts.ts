// Receipts of the accounts' own operations, read by their hashes rather than watched: the bundler's receipt once it
// lands, then the bundle's transaction for its price per gas, its L1 fee and its calldata, so each operation's share
// of the L1 fee is known. Each becomes one `UserOperationIncluded`, written through `ChainFacts` (once, however often
// it is asked for). What it cost, and whom, is priced from these facts where it is recorded (`GasPolicy.record`).
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainError } from "@bluechip/chain/ChainError"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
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

/** What a bundle's transaction used: its gas, and the sum of its operations' `actualGasUsed`. */
export interface BundleGas {
  readonly gasUsed: bigint
  readonly operationsGasUsed: bigint
}

const packedOperation = parseAbiParameters(
  "(address sender, uint256 nonce, bytes initCode, bytes callData, bytes32 accountGasLimits, uint256 preVerificationGas, bytes32 gasFees, bytes paymasterAndData, bytes signature)"
)

const SEQUENCE_BITS = BigInt(64)
const SEQUENCE_MASK = (BigInt(1) << SEQUENCE_BITS) - BigInt(1)

/** The accounts' own operations, once they land. */
export class Receipts extends Context.Service<Receipts, {
  /**
   * Waits for the operation `userOpHash` to land (two minutes at most), records it once it is `CONFIRMATIONS` deep,
   * and returns its receipt with what the bundle's transaction used: its gas, and every operation's in it, so an
   * operation's share of settling the bundle is known. A failed operation is recorded too, as `success: false`.
   */
  readonly await: (userOpHash: Hex) => Effect.Effect<
    { readonly included: UserOperationIncluded; readonly receipt: Receipt; readonly bundle: BundleGas },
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

        const bundled = parseEventLogs({ abi: entryPoint07Abi, eventName: "UserOperationEvent", logs: receipt.logs })
        const included = bundled.find((log) => log.args.userOpHash.toLowerCase() === userOpHash.toLowerCase())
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
        return {
          included: event,
          receipt: toReceipt(operation),
          bundle: {
            gasUsed: receipt.gasUsed,
            operationsGasUsed: bundled.reduce((total, log) => total + log.args.actualGasUsed, BigInt(0))
          }
        }
      })

      return Receipts.of({ await: await_ })
    })
  )
}
