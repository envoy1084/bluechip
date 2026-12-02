import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { ChainError } from "@bluechip/chain/ChainError"
import { callBundler } from "@bluechip/chain/ChainTelemetry"
import { baseFees } from "@bluechip/chain/gas/Fees"
import { ethPriceOrNull } from "@bluechip/chain/market/Prices"
import { Unavailable } from "@bluechip/domain/Errors"
import type { OperationKind } from "@bluechip/domain/gas/Gas"
import type { Address, UserId } from "@bluechip/domain/Ids"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import type * as KernelAccount from "@namera-ai/sdk/effect/accounts/KernelAccount"
import { isoBase64URL } from "@simplewebauthn/server/helpers"
import { eq } from "drizzle-orm"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { randomInt } from "node:crypto"
import { type Hex, hexToBytes, type Log, parseAbi, zeroAddress } from "viem"
import {
  formatUserOperation,
  formatUserOperationRequest,
  getUserOperationHash,
  InsufficientPrefundError,
  type RpcUserOperation,
  type SmartAccount,
  toWebAuthnAccount,
  type UserOperation,
  type UserOperationReceipt
} from "viem/account-abstraction"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { Namera } from "../../platform/namera/Namera.ts"
import { GasPaid, record } from "../../platform/telemetry/Metrics.ts"
import { GasPolicy } from "../gas/GasPolicy.ts"
import { type Priority, Sender } from "../sending/Sender.ts"
import { userOperations } from "../sending/tables.ts"

/** One of the passkeys that own an account, and the account's address. */
export interface OwnerPasskey {
  readonly credentialId: string
  readonly publicKey: string
  readonly account: string
}

/** A call the account makes. */
export interface Call {
  readonly to: Hex
  readonly data: Hex
}

/**
 * A user operation's receipt: its transaction, whether its calls succeeded, the logs they emitted, and its gas: what
 * it was charged (in wei, and in dollars when known) and whether the person paid it (`account`: their ETH or their
 * cash through Circle) or bluechip did (`sponsor`). Read from the bundler it is the account's `actualGasCost`; once
 * recorded (`GasPolicy.record`), what it was really charged.
 */
export interface Receipt {
  readonly success: boolean
  readonly txHash: Hex
  readonly logs: ReadonlyArray<Log>
  readonly gas: { readonly wei: bigint; readonly usd: number | null; readonly paidBy: "account" | "sponsor" }
}

/** The receipt of a user operation, as the bundler reports it. */
export const toReceipt = (receipt: UserOperationReceipt): Receipt => ({
  success: receipt.success,
  txHash: receipt.receipt.transactionHash,
  logs: receipt.logs,
  gas: {
    wei: receipt.actualGasCost,
    usd: null,
    paidBy: receipt.paymaster === undefined || receipt.paymaster === zeroAddress ? "account" : "sponsor"
  }
})

/**
 * The receipt as the `index`th of `count` trades sent in its operation reads it: the gas shared between them, the
 * first carrying what doesn't divide evenly.
 */
export const shareOf = (receipt: Receipt, index: number, count: number): Receipt => {
  const each = receipt.gas.wei / BigInt(count)
  const wei = index === 0 ? receipt.gas.wei - each * BigInt(count - 1) : each
  const usd = receipt.gas.usd === null ? null : receipt.gas.usd / count
  return { ...receipt, gas: { ...receipt.gas, wei, usd } }
}

// ERC-4337's AA21: the account couldn't pay the operation's prefund, so it has no ETH for gas and nothing sponsors it.
// The bundler's code reaches us inside a chain of wrapped errors (Effect's, viem's, Namera's), so every cause is read.
const paysNoPrefund = (cause: unknown): boolean => {
  for (let error = cause; error instanceof Error; error = error.cause) {
    if (error instanceof InsufficientPrefundError || /\bAA21\b/.test(error.message)) return true
  }
  return false
}

// The EntryPoint's nonce for a key: each key of an account counts its own sequence.
const entryPointNonceAbi = parseAbi(["function getNonce(address sender, uint192 key) view returns (uint256)"])

// Kernel reads the validator from a nonce key's first 22 bytes and leaves its last 2 free, so an account runs that many
// sequences side by side (agents' lanes are some of them). Each operation its owner prepares takes one at random, so
// operations prepared before any is signed never share a nonce, whichever is signed first; two picking the same key
// while both wait is a 1 in 65,535 chance, and then only the later one is refused, as before.
const PARALLEL_KEYS = 0x10000
const SEQUENCE_BITS = BigInt(64)

// Any of the account's passkeys may sign what one of them prepared. The bundler estimates call gas with the preparing
// passkey's stub signature, whose validation warms that passkey's storage; a call reading another passkey's storage
// (removing it, say) then pays for cold reads the estimate never saw. This covers a few cold slots.
const OTHER_SIGNER_CALL_GAS = BigInt(20_000)

/** The user operation's hash as WebAuthn's challenge (base64url of its 32 bytes). */
export const challengeOf = (hash: Hex) => isoBase64URL.fromBuffer(hexToBytes(hash) as Uint8Array<ArrayBuffer>)

/**
 * User operations of an account owned by a passkey. The server never holds the passkey: it builds the operation and
 * its hash, the user's browser signs that hash, and the server sends the operation with the browser's signature.
 */
export class OwnerOperations extends Context.Service<OwnerOperations, {
  /** The owner's Kernel account, for reads and grants that need it (it signs nothing without the browser). */
  readonly account: (passkey: OwnerPasskey) => Effect.Effect<KernelAccount.KernelAccount, Unavailable>
  /**
   * Builds the account's user operation for `calls` (deploying the account too when it has no code yet), with gas and
   * fees from the bundler (call gas at least `minCallGas`), and the hash its owner signs. Stored as is, so what the
   * user signs is what gets sent.
   */
  readonly prepare: (
    passkey: OwnerPasskey,
    calls: ReadonlyArray<Call>,
    minCallGas?: bigint
  ) => Effect.Effect<
    { readonly userOperation: Record<string, unknown>; readonly hash: Hex; readonly deploysAccount: boolean },
    Unavailable
  >
  /**
   * Signs the prepared operation with the browser's assertion and sends it through the sender, sponsored (its gas
   * held against the month), as `operation` says it is; returns its hash.
   */
  readonly send: (
    passkey: OwnerPasskey,
    prepared: Record<string, unknown>,
    assertion: typeof AuthenticationCredential.Type,
    operation: { readonly userId: UserId; readonly kind: OperationKind; readonly priority: Priority }
  ) => Effect.Effect<Hex, Unavailable>
  /**
   * Sends an operation `account` signed (an owner's, or a session's of the account's: a recovery key's or its guard's)
   * through the sender, sponsored (its gas held against the month), as `operation` says it is; returns its hash.
   */
  readonly submit: (
    account: SmartAccount,
    signed: UserOperation<"0.7">,
    operation: {
      readonly userId: UserId
      readonly account: Hex
      readonly kind: OperationKind
      readonly priority: Priority
    }
  ) => Effect.Effect<Hex, Unavailable>
  /** Waits for the operation to land; `kind` says what it was for, in the user operations' metrics. */
  readonly wait: (passkey: OwnerPasskey, hash: Hex) => Effect.Effect<Receipt, Unavailable>
}>()("@bluechip/server/OwnerOperations") {
  static readonly layer = Layer.effect(
    OwnerOperations,
    Effect.gen(function*() {
      const config = yield* AppConfig
      const namera = yield* Namera
      const deployment = yield* ChainDeployment
      const chain = yield* ChainClient
      const db = yield* Database
      const events = yield* EventLog
      const gas = yield* GasPolicy
      const sender = yield* Sender

      const unavailable = (cause: unknown) =>
        Effect.logWarning("Owner operation failed", Cause.pretty(Cause.fail(cause))).pipe(
          Effect.andThen(
            Effect.fail(
              new Unavailable({ dependency: paysNoPrefund(cause) ? "gas" : "chain", retryAfterSeconds: null })
            )
          )
        )

      // The owner as viem's WebAuthn account: `assertion` is what the user's browser signed, handed to the signing code
      // as if the authenticator had just answered.
      const kernelAccount = (passkey: OwnerPasskey, assertion?: typeof AuthenticationCredential.Type) =>
        namera.kernelAccount(
          toWebAuthnAccount({
            credential: { id: passkey.credentialId, publicKey: passkey.publicKey as Hex },
            // Given explicitly: without it, ox reads the relying party from `window`, which a server doesn't have.
            rpId: config.rpId,
            getFn: async () => {
              if (assertion === undefined) throw new Error("the owner's signature is collected in the browser")
              const buffer = (value: string) => isoBase64URL.toBuffer(value).buffer as ArrayBuffer
              return {
                id: assertion.id,
                type: "public-key",
                response: {
                  clientDataJSON: buffer(assertion.response.clientDataJSON),
                  authenticatorData: buffer(assertion.response.authenticatorData),
                  signature: buffer(assertion.response.signature)
                }
              } as never
            }
          }),
          passkey.account as Hex
        ).pipe(Effect.catch(unavailable))

      const prepare = Effect.fn("OwnerOperations.prepare")(
        function*(passkey: OwnerPasskey, calls: ReadonlyArray<Call>, minCallGas?: bigint) {
          const account = yield* kernelAccount(passkey)
          const bundler = namera.bundlerClient(account)

          const owned = yield* chain.use("owner nonce", () => account.getNonce()).pipe(Effect.catch(unavailable))
          const key = ((owned >> SEQUENCE_BITS) & ~BigInt(PARALLEL_KEYS - 1)) | BigInt(randomInt(1, PARALLEL_KEYS))
          const nonce = yield* chain.use("owner nonce", (client) =>
            client.readContract({
              address: deployment.entryPoint,
              abi: entryPointNonceAbi,
              functionName: "getNonce",
              args: [account.address, key]
            })).pipe(Effect.catch(unavailable))

          // On the local bundler, Base's fees: its default follows the local chain's 1 gwei tip, a thousand times
          // Base's. Alchemy's bundler prices fees itself (zero under its sponsorship).
          const fees = namera.provider === "alto" ?
            baseFees(
              (yield* chain.use("read the base fee", (client) => client.getBlock()).pipe(Effect.catch(unavailable)))
                .baseFeePerGas ?? BigInt(0)
            ) :
            {}
          const prepared = yield* callBundler(
            "prepareUserOperation",
            namera.provider,
            () => bundler.prepareUserOperation({ account, calls: [...calls], nonce, ...fees })
          ).pipe(Effect.catch(unavailable))
          const estimated = prepared.callGasLimit + OTHER_SIGNER_CALL_GAS
          const userOperation = {
            ...prepared,
            // Some calls are estimated short (a swap, see `swapCallGas`): a floor keeps them whole.
            callGasLimit: minCallGas !== undefined && estimated < minCallGas ? minCallGas : estimated,
            signature: "0x"
          } as UserOperation<"0.7">
          const hash = getUserOperationHash({
            userOperation,
            entryPointAddress: account.entryPoint.address,
            entryPointVersion: "0.7",
            chainId: deployment.chainId
          })
          return {
            userOperation: formatUserOperationRequest(userOperation) as Record<string, unknown>,
            hash,
            deploysAccount: userOperation.factory !== undefined && userOperation.factory !== null
          }
        }
      )

      const send = Effect.fn("OwnerOperations.send")(function*(
        passkey: OwnerPasskey,
        prepared: Record<string, unknown>,
        assertion: typeof AuthenticationCredential.Type,
        operation: { readonly userId: UserId; readonly kind: OperationKind; readonly priority: Priority }
      ) {
        const account = yield* kernelAccount(passkey, assertion)
        const userOperation = formatUserOperation(prepared as unknown as RpcUserOperation<"0.7">) as UserOperation<
          "0.7"
        >
        const signature = yield* Effect.tryPromise({
          try: () => account.signUserOperation(userOperation),
          catch: (cause) => new ChainError({ operation: "sign the owner's operation", cause })
        }).pipe(Effect.catch(unavailable))
        return yield* submit(account, { ...userOperation, signature }, {
          ...operation,
          account: passkey.account as Hex
        })
      })

      const submit = Effect.fn("OwnerOperations.submit")(function*(
        account: SmartAccount,
        signed: UserOperation<"0.7">,
        operation: {
          readonly userId: UserId
          readonly account: Hex
          readonly kind: OperationKind
          readonly priority: Priority
        }
      ) {
        const bundler = namera.bundlerClient(account)
        const hash = getUserOperationHash({
          chainId: chain.deployment.chainId,
          entryPointAddress: account.entryPoint.address,
          entryPointVersion: "0.7",
          userOperation: signed
        })
        yield* Effect.annotateCurrentSpan("user_op.hash", hash)

        // Owner and safety operations are sponsored whatever the gas mode: their hold counts against the month.
        // Priced at the market's fees and with its L1 fee, never at nothing; a safety operation still goes out when the
        // price can't be read.
        const now = yield* DateTime.now
        const gasLimits = signed.callGasLimit + signed.verificationGasLimit + signed.preVerificationGas +
          (signed.paymasterVerificationGasLimit ?? BigInt(0)) + (signed.paymasterPostOpGasLimit ?? BigInt(0))
        const maxUsd = yield* gas.maxUsd({
          gasLimits,
          maxFeePerGas: signed.maxFeePerGas,
          data: signed.callData,
          payer: "sponsored"
        }).pipe(
          Effect.catch((error) =>
            operation.kind === "safety" ?
              Effect.as(Effect.logWarning("A safety operation's gas couldn't be priced; holding nothing", error), 0) :
              unavailable(error)
          )
        )
        yield* gas.decide({
          userId: operation.userId,
          key: hash,
          kind: operation.kind === "trade" ? "owner" : operation.kind,
          maxUsd,
          until: DateTime.addDuration(now, sender.holdFor)
        })
        yield* sender.submit({
          userId: operation.userId,
          account: operation.account,
          lane: null,
          nonce: signed.nonce,
          hash,
          kind: operation.kind,
          priority: operation.priority,
          payer: "sponsored",
          maxUsd,
          // Straight to the bundler: viem's `sendUserOperation` would prepare (and re-estimate) the operation again.
          send: callBundler("eth_sendUserOperation", namera.provider, () =>
            bundler.request({
              method: "eth_sendUserOperation",
              params: [formatUserOperationRequest(signed), account.entryPoint.address]
            }))
        }).pipe(Effect.catch(unavailable))
        return hash
      })

      const wait = Effect.fn("OwnerOperations.wait")(function*(_passkey: OwnerPasskey, hash: Hex) {
        yield* Effect.annotateCurrentSpan("user_op.hash", hash)
        const followed = yield* sender.follow(hash)
        if (followed._tag === "Dropped") {
          yield* gas.release(hash)
          return yield* unavailable(new Error(`operation ${hash} wasn't included`))
        }

        const [owner] = yield* db.select({
          userId: userOperations.userId,
          kind: userOperations.kind,
          account: userOperations.account
        }).from(userOperations).where(eq(userOperations.hash, hash)).pipe(Effect.orDie)
        if (owner === undefined) return followed.receipt

        const recorded = yield* gas.record(db, {
          userId: owner.userId as UserId,
          key: hash,
          account: owner.account as Address,
          included: followed.included,
          bundle: followed.bundle,
          logs: followed.receipt.logs,
          ethUsd: yield* ethPriceOrNull(chain)
        })
        yield* events.wake
        if (recorded.usd !== null) yield* record(GasPaid, recorded.usd, { kind: owner.kind, payer: recorded.payer })
        return {
          ...followed.receipt,
          gas: { wei: recorded.wei, usd: recorded.usd, paidBy: recorded.payer === "sponsored" ? "sponsor" : "account" }
        } satisfies Receipt
      })

      return OwnerOperations.of({ account: (passkey) => kernelAccount(passkey), prepare, send, submit, wait })
    })
  )
}
