/**
 * Accounts on the devnet or a fork, as their owners use them: a Kernel account owned by a software passkey, deployed
 * by its first operation, sending the owner's operations through the bundler and paying gas from its ETH or in USDC
 * through Circle's paymaster.
 *
 * @since 0.0.0
 */
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { paymasterFor, paysInUsdc } from "@bluechip/chain/gas/Paymasters"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as KernelAccount from "@namera-ai/sdk/accounts/KernelAccount"
import type * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { type Address, createPublicClient, type Hex, http } from "viem"
import {
  createBundlerClient,
  type SmartAccount,
  type UserOperationReceipt,
  type WebAuthnAccount
} from "viem/account-abstraction"
import { base } from "viem/chains"
import { Devnet } from "./Devnet.ts"
import { DevnetError } from "./DevnetError.ts"
import { BASE_FEES } from "./Fees.ts"
import { softwarePasskey } from "./Passkeys.ts"

// On a fork, a first read goes on to Base through the RPC: a slow answer, not a failed one.
const TIMEOUT = 60_000

/**
 * How an operation pays for gas: the account's ETH, or USDC through Circle's paymaster.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type GasPayment = "eth" | "circle"

/**
 * An account and its owner's passkey. Experimental, as Namera's accounts are.
 *
 * @stability experimental
 * @category models
 * @since 0.0.0
 */
export interface TestAccount {
  readonly account: Address
  readonly owner: WebAuthnAccount
  /** The account as its owner signs for it. */
  readonly smartAccount: KernelAccount.KernelAccount
  /**
   * Sends `calls` as one operation signed by the owner's passkey and waits for it to land; a revert fails. A swap's
   * estimate comes in short (Aerodrome's swap hook checks the gas left), so a trade gives its `callGasLimit` as the
   * server does (`SHAPE_GAS`).
   */
  readonly send: (
    calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>,
    options?: { readonly gas?: GasPayment | undefined; readonly callGasLimit?: bigint | undefined }
  ) => Effect.Effect<UserOperationReceipt, DevnetError>
  /** The bundler's estimate of `calls`' call gas, as the owner's operation (before the server adds its floor). */
  readonly estimateCallGas: (
    calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>
  ) => Effect.Effect<bigint, DevnetError>
}

/**
 * Makes accounts and sends their owners' operations. Experimental, as Namera's accounts are.
 *
 * @stability experimental
 * @category services
 * @since 0.0.0
 */
export class TestAccounts extends Context.Service<TestAccounts, {
  /**
   * The account of `owner` (a new passkey by default), holding `funds` (by token, its own units: USDC, WETH or cbBTC
   * on a fork) and 1 ETH. It isn't deployed until its first operation.
   */
  readonly make: (options?: {
    readonly owner?: WebAuthnAccount | undefined
    readonly funds?: Partial<Record<RouteToken, bigint>> | undefined
  }) => Effect.Effect<TestAccount, DevnetError>
  /**
   * The account of `owner`, as it is: nothing funded. `address` is an account `owner` was added to (its own
   * counterfactual account by default).
   */
  readonly of: (owner: WebAuthnAccount, address?: Address | undefined) => Effect.Effect<TestAccount, DevnetError>
  /**
   * Sends `calls` as one operation of `account` (an account under a session's grant: a recovery passkey's, the
   * guard's), paying gas from the account's ETH, and waits for it to land; a revert fails.
   */
  readonly sendAs: (
    account: SmartAccount,
    calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>
  ) => Effect.Effect<UserOperationReceipt, DevnetError>
}>()("@bluechip/devnet/TestAccounts") {
  /**
   * @since 0.0.0
   */
  static readonly layer = Layer.effect(
    TestAccounts,
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const deployment = yield* ChainDeployment
      const client = createPublicClient({ chain: base, transport: http(devnet.rpcUrl, { timeout: TIMEOUT }) })
      const bundlerFor = (account: SmartAccount, paymaster?: Paymaster.Paymaster) =>
        createBundlerClient({
          account,
          client,
          transport: http(devnet.bundlerUrl, { timeout: TIMEOUT }),
          pollingInterval: 100,
          userOperation: { estimateFeesPerGas: async () => BASE_FEES },
          ...(paymaster === undefined ? {} : { paymaster })
        })

      const sendWith = Effect.fnUntraced(function*(
        bundler: ReturnType<typeof bundlerFor>,
        calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>,
        callGasLimit?: bigint | undefined
      ) {
        const receipt = yield* Effect.tryPromise({
          try: async () => {
            const hash = await bundler.sendUserOperation({
              calls: calls.map(({ data, to }) => ({ to, data })),
              ...(callGasLimit === undefined ? {} : { callGasLimit })
            })
            return await bundler.waitForUserOperationReceipt({ hash, timeout: 30_000 })
          },
          catch: (cause) => new DevnetError({ operation: "sending", cause })
        })
        if (receipt.success) return receipt
        return yield* new DevnetError({ operation: "sending", cause: receipt.reason ?? "reverted" })
      })

      const of = Effect.fnUntraced(function*(owner: WebAuthnAccount, address?: Address | undefined) {
        const smartAccount = yield* Effect.tryPromise({
          try: () => KernelAccount.from({ client, owner, ...(address === undefined ? {} : { address }) }),
          catch: (cause) => new DevnetError({ operation: "building the account", cause })
        })
        const bundlers = {
          eth: bundlerFor(smartAccount),
          circle: paysInUsdc(deployment)
            ? bundlerFor(smartAccount, paymasterFor(deployment, "usdc", smartAccount))
            : undefined
        }

        const send: TestAccount["send"] = Effect.fnUntraced(function*(calls, options = {}) {
          const bundler = bundlers[options.gas ?? "eth"]
          if (bundler === undefined) {
            return yield* new DevnetError({ operation: "sending", cause: `no paymaster on ${deployment.network}` })
          }
          return yield* sendWith(bundler, calls, options.callGasLimit)
        })

        const estimateCallGas: TestAccount["estimateCallGas"] = (calls) =>
          Effect.tryPromise({
            try: () => bundlers.eth.estimateUserOperationGas({ calls: calls.map(({ data, to }) => ({ to, data })) }),
            catch: (cause) => new DevnetError({ operation: "estimating as the owner", cause })
          }).pipe(Effect.map((estimate) => estimate.callGasLimit))

        return { account: smartAccount.address, owner, smartAccount, send, estimateCallGas }
      })

      const make = Effect.fnUntraced(function*(options: {
        readonly owner?: WebAuthnAccount | undefined
        readonly funds?: Partial<Record<RouteToken, bigint>> | undefined
      } = {}) {
        const account = yield* of(options.owner ?? softwarePasskey())
        yield* devnet.anvil.setBalance(account.account, BigInt(10) ** BigInt(18))
        for (const [token, amount] of Object.entries(options.funds ?? {})) {
          yield* devnet.fund(account.account, token as RouteToken, amount!)
        }
        // In a block, so a bundler reading the latest block by its number sees the funds.
        yield* devnet.anvil.mine()
        return account
      })

      return TestAccounts.of({ make, of, sendAs: (account, calls) => sendWith(bundlerFor(account), calls) })
    })
  )
}
