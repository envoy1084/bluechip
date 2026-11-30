/**
 * One Anvil node, over JSON-RPC: reads, transactions that wait for their receipt and fail with their revert, and
 * Anvil's own powers (code, storage, balances, impersonation, the clock, state dumps). The devnet's controls and its
 * capture are built on it.
 *
 * @since 0.0.0
 */
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import {
  type Address,
  type Chain,
  type Client,
  createTestClient,
  type Hex,
  http,
  type HttpTransport,
  numberToHex,
  pad,
  type PublicActions,
  publicActions,
  type TestActions,
  type TestRpcSchema,
  type TransactionReceipt,
  type WalletActions,
  walletActions
} from "viem"
import { base } from "viem/chains"
import { ADMIN } from "./Accounts.ts"
import { DevnetError } from "./DevnetError.ts"

/**
 * viem's client for an Anvil node: test, public and wallet actions, on Base's chain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type AnvilClient = Client<
  HttpTransport,
  Chain,
  undefined,
  TestRpcSchema<"anvil">,
  TestActions & PublicActions<HttpTransport, Chain> & WalletActions<Chain>
>

const makeClient = (url: string): AnvilClient =>
  createTestClient({ chain: base as Chain, mode: "anvil", transport: http(url), pollingInterval: 20 })
    .extend(publicActions)
    .extend(walletActions) as never

const DEFAULT_GAS = BigInt(16_777_216)

interface Frame {
  readonly to?: string
  readonly error?: string
  readonly revertReason?: string
  readonly output?: string
  readonly calls?: ReadonlyArray<Frame>
}

const failedFrame = (frame: Frame): string => {
  const failed = frame.calls?.find((call) => call.error !== undefined)
  if (failed !== undefined) return failedFrame(failed)
  return `${frame.to}: ${frame.revertReason ?? frame.error} ${frame.output ?? ""}`.trim()
}

/**
 * A transaction the node sends from an account it holds (the admin by default) or impersonates.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Transaction {
  readonly to: Address
  readonly data?: Hex | undefined
  readonly value?: bigint | undefined
  readonly from?: Address | undefined
  readonly gas?: bigint | undefined
}

/**
 * An Anvil node.
 *
 * @stability unstable
 * @category services
 * @since 0.0.0
 */
export class Anvil extends Context.Service<Anvil, {
  readonly url: string
  readonly client: AnvilClient
  readonly use: <A>(operation: string, f: (client: AnvilClient) => Promise<A>) => Effect.Effect<A, DevnetError>
  /** Any JSON-RPC method, for the ones viem doesn't type. */
  readonly request: (method: string, params?: ReadonlyArray<unknown>) => Effect.Effect<unknown, DevnetError>
  readonly call: (transaction: Transaction) => Effect.Effect<Hex, DevnetError>
  /**
   * Sends `transaction` (with 16.7M gas unless it says) and waits for its receipt; a revert fails with the deepest
   * failing call of its trace.
   */
  readonly send: (label: string, transaction: Transaction) => Effect.Effect<TransactionReceipt, DevnetError>
  /** Deploys `initCode` from the admin and returns where it landed. */
  readonly deploy: (label: string, initCode: Hex) => Effect.Effect<Address, DevnetError>
  readonly setCode: (address: Address, code: Hex) => Effect.Effect<void, DevnetError>
  readonly setStorage: (address: Address, slot: Hex, value: Hex | bigint) => Effect.Effect<void, DevnetError>
  readonly setBalance: (address: Address, wei: bigint) => Effect.Effect<void, DevnetError>
  /** Runs `effect` while the node signs as `address` (a contract too). */
  readonly impersonating: <A, E, R>(
    address: Address,
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | DevnetError, R>
  readonly mine: (blocks?: number) => Effect.Effect<void, DevnetError>
  /** The latest block's time (Unix seconds). */
  readonly latestTime: Effect.Effect<number, DevnetError>
  /** Moves the node's clock to `seconds` (Unix): the next block is dated then, and later ones count on from it. */
  readonly setTime: (seconds: number) => Effect.Effect<void, DevnetError>
  /** The node's state, gzipped JSON as `anvil_dumpState` gives it. */
  readonly dumpState: Effect.Effect<Uint8Array, DevnetError>
}>()("@bluechip/devnet/Anvil") {
  /**
   * The node at `url`.
   *
   * @since 0.0.0
   */
  static make(url: string): Anvil["Service"] {
    const client = makeClient(url)
    const use = <A>(operation: string, f: (client: AnvilClient) => Promise<A>) =>
      Effect.tryPromise({ try: () => f(client), catch: (cause) => new DevnetError({ operation, cause }) })
    const request = (method: string, params: ReadonlyArray<unknown> = []) =>
      use(method, (anvil) => anvil.request({ method, params } as never) as Promise<unknown>)

    const call = (transaction: Transaction) =>
      use(
        "eth_call",
        (anvil) =>
          anvil.call({ account: transaction.from ?? ADMIN, to: transaction.to, data: transaction.data })
            .then((result) => result.data ?? "0x")
      )

    const send = Effect.fnUntraced(function*(label: string, transaction: Transaction) {
      const receipt = yield* use(label, async (anvil) => {
        const hash = await anvil.sendTransaction({
          account: transaction.from ?? ADMIN,
          chain: base as Chain,
          to: transaction.to,
          data: transaction.data,
          value: transaction.value,
          // Anvil's estimates come in short where gas left decides a branch (Aerodrome's swap hook records a swap
          // only with enough gas left): a fixed limit far above any of the devnet's own transactions.
          gas: transaction.gas ?? DEFAULT_GAS
        })
        return await anvil.waitForTransactionReceipt({ hash, pollingInterval: 20 })
      })
      if (receipt.status === "success") return receipt

      // The deepest frame that failed, from the transaction's own trace.
      const trace = yield* request("debug_traceTransaction", [receipt.transactionHash, { tracer: "callTracer" }]).pipe(
        Effect.map((frame) => failedFrame(frame as Frame)),
        Effect.catch((error) => Effect.succeed(error.message))
      )
      return yield* new DevnetError({ operation: label, cause: `reverted: ${trace}` })
    })

    const setStorage = (address: Address, slot: Hex, value: Hex | bigint) =>
      use("anvil_setStorageAt", (anvil) =>
        anvil.setStorageAt({
          address,
          index: slot,
          value: typeof value === "bigint" ? numberToHex(value, { size: 32 }) : pad(value)
        }))

    const deploy = (label: string, initCode: Hex) =>
      use(label, async (anvil) => {
        const hash = await anvil.sendTransaction({ account: ADMIN, chain: base as Chain, data: initCode })
        return await anvil.waitForTransactionReceipt({ hash, pollingInterval: 20 })
      }).pipe(
        Effect.flatMap((receipt) =>
          receipt.status === "success" && receipt.contractAddress
            ? Effect.succeed(receipt.contractAddress)
            : Effect.fail(new DevnetError({ operation: label, cause: "the deployment reverted" }))
        )
      )

    return Anvil.of({
      url,
      deploy,
      client,
      use,
      request,
      call,
      send,
      setCode: (address, code) => use("anvil_setCode", (anvil) => anvil.setCode({ address, bytecode: code })),
      setStorage,
      setBalance: (address, wei) => use("anvil_setBalance", (anvil) => anvil.setBalance({ address, value: wei })),
      impersonating: (address, effect) =>
        Effect.acquireUseRelease(
          use("anvil_impersonateAccount", (anvil) => anvil.impersonateAccount({ address })),
          () => effect,
          () =>
            Effect.ignore(use("anvil_stopImpersonatingAccount", (anvil) => anvil.stopImpersonatingAccount({ address })))
        ),
      mine: (blocks = 1) => use("anvil_mine", (anvil) => anvil.mine({ blocks })),
      latestTime: use("eth_getBlockByNumber", (anvil) => anvil.getBlock()).pipe(
        Effect.map((block) => Number(block.timestamp))
      ),
      setTime: (seconds) => request("anvil_setTime", [seconds]).pipe(Effect.asVoid),
      dumpState: use("anvil_dumpState", (anvil) => anvil.dumpState()).pipe(
        Effect.map((dump) => Buffer.from(dump.slice(2), "hex"))
      )
    })
  }

  /**
   * The node at `url`, as a layer.
   *
   * @since 0.0.0
   */
  static readonly layer = (url: string) => Layer.succeed(Anvil, Anvil.make(url))
}
