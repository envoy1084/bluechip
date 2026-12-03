import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainError } from "@bluechip/chain/ChainError"
import { paperFeedWriterAbi, paperTokenAbi } from "@bluechip/chain/deployments/PaperAbis"
import { toRaw } from "@bluechip/chain/Units"
import type { TxHash } from "@bluechip/domain/Ids"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Semaphore from "effect/Semaphore"
import { type Address, createWalletClient, encodeFunctionData, type Hex, http, isAddressEqual, keccak256 } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { type SlotKind, Slots } from "../../platform/slots/Slots.ts"

/**
 * The operator's transaction went out (its hash is known) but whether it landed isn't: it may still be mined, so
 * nothing that depends on it is undone.
 */
export class OperatorUnconfirmed extends Data.TaggedError("OperatorUnconfirmed")<{
  readonly txHash: TxHash
  readonly cause: unknown
}> {}

// One operator transaction at a time across every runner: they share its nonce. A slot outlasts the slowest
// transaction's wait for its receipt.
const OPERATOR: SlotKind = { name: "paper.operator", max: 1, lasts: "5 minutes" }

/**
 * Paper money's operator: the key that owns the test tokens and the feed writer on Base Sepolia
 * (`OPERATOR_PRIVATE_KEY`, the deployment's `paper.operator`). It mints test USDC and writes the feeds, one
 * transaction at a time across every runner (one nonce stream, a slot in `Slots`), each waited on until it is mined.
 * Only provided where the deployment has paper money; startup fails there without the key, or with another key.
 */
export class Operator extends Context.Service<Operator, {
  readonly address: Address
  /**
   * Mints `amount` of test USDC (the app's 6 decimals, scaled to the token's) to `to`. Fails `ChainError` when nothing
   * was sent (or it reverted), and `OperatorUnconfirmed` when it was sent but its receipt couldn't be read.
   */
  readonly mintUsdc: (to: Address, amount: bigint) => Effect.Effect<TxHash, ChainError | OperatorUnconfirmed>
  /** Writes each feed's new answer (at the feed's decimals) in one `PaperFeedWriter.push`. */
  readonly pushFeeds: (
    updates: ReadonlyArray<{ readonly feed: Address; readonly answer: bigint }>
  ) => Effect.Effect<TxHash, ChainError | OperatorUnconfirmed>
  /** The operator's ETH, which pays for its transactions. */
  readonly ethBalance: Effect.Effect<bigint, ChainError>
}>()("@bluechip/server/Operator") {
  static readonly layer = Layer.effect(
    Operator,
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const slots = yield* Slots
      const paper = chain.deployment.paper
      if (paper === null) return yield* Effect.die(new Error(`Operator: ${chain.network} has no paper money`))

      const account = privateKeyToAccount(
        Redacted.value(yield* Config.Redacted("OPERATOR_PRIVATE_KEY")) as `0x${string}`
      )
      if (!isAddressEqual(account.address, paper.operator)) {
        return yield* Effect.die(
          new Error(`Operator: OPERATOR_PRIVATE_KEY is ${account.address}, not the deployment's ${paper.operator}`)
        )
      }

      const wallet = createWalletClient({ account, chain: chain.deployment.chain, transport: http(chain.rpcUrl) })
      const transactions = yield* Semaphore.make(1)

      // Signed before it is sent, so its hash is known: once it may have gone out, a failure says it's unconfirmed.
      const send = Effect.fnUntraced(
        function*(operation: string, to: Address, data: Hex) {
          const signed = yield* chain.use(
            operation,
            async () => wallet.signTransaction((await wallet.prepareTransactionRequest({ to, data })) as never)
          )
          const hash = keccak256(signed)
          const unconfirmed = (cause: unknown) => new OperatorUnconfirmed({ txHash: hash as TxHash, cause })

          yield* Effect.tryPromise({
            try: () => wallet.sendRawTransaction({ serializedTransaction: signed }),
            catch: unconfirmed
          })
          const receipt = yield* Effect.tryPromise({
            try: () => chain.client.waitForTransactionReceipt({ hash }),
            catch: unconfirmed
          })
          if (receipt.status !== "success") {
            return yield* new ChainError({ operation, cause: `reverted in ${hash}` })
          }
          return hash as TxHash
        },
        transactions.withPermit,
        (effect) => slots.within(OPERATOR, paper.operator, effect)
      )

      return Operator.of({
        address: account.address,
        mintUsdc: (to, amount) =>
          send(
            "operator mint test USDC",
            chain.deployment.usdc,
            encodeFunctionData({
              abi: paperTokenAbi,
              functionName: "mint",
              args: [to, toRaw(chain.deployment, "USDC", amount, "down")]
            })
          ).pipe(Effect.withSpan("Operator.mintUsdc")),
        pushFeeds: (updates) =>
          send(
            "operator push feeds",
            paper.feedWriter,
            encodeFunctionData({
              abi: paperFeedWriterAbi,
              functionName: "push",
              args: [updates.map((update) => update.feed), updates.map((update) => update.answer)]
            })
          ).pipe(Effect.withSpan("Operator.pushFeeds")),
        ethBalance: chain.use("operator balance", (client) => client.getBalance({ address: account.address }))
      })
    })
  )
}
