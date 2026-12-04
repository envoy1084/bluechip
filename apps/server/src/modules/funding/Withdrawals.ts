import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { assetsOf } from "@bluechip/chain/funding/Balances"
import { fromRaw, toRaw } from "@bluechip/chain/Units"
import { usdBucket } from "@bluechip/domain/analytics/Buckets"
import {
  type Conflict,
  InsufficientCash,
  InvalidRequest,
  type NotFound,
  type SignatureRejected,
  Unavailable
} from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { Address, SigningRequestId, TransferId, UserId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { formatDollars } from "@bluechip/domain/policies/Format"
import { SigningRequest, type Transfer } from "@bluechip/domain/portfolio/Transfer"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import { and, eq, isNotNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { typeid } from "typeid-js"
import { encodeFunctionData, erc20Abi, getAddress, type Hex, isAddress, zeroAddress } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import {
  count,
  record as recordMetric,
  usd,
  Withdrawals as WithdrawalsMetric,
  WithdrawalsValue
} from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Reservations } from "../intents/Reservations.ts"
import { EnsNames } from "../names/EnsNames.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { Sender } from "../sending/Sender.ts"
import { OwnerOperations, type OwnerPasskey } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { transfers } from "./tables.ts"
import { toTransfer } from "./Transfers.ts"

/**
 * USDC withdrawals, signed by the account's passkey: `prepare` builds the user operation and returns its hash for the
 * browser to sign, `confirm` checks that signature and sends it, then follows it to its receipt in the background
 * (pending withdrawals are picked up again after a restart).
 */
export class Withdrawals extends Context.Service<Withdrawals, {
  readonly prepare: (
    owner: Owner,
    input: {
      readonly requestId: string
      readonly to: string
      readonly amount: Usdc
      readonly acknowledged?: boolean | undefined
    }
  ) => Effect.Effect<SigningRequest, InsufficientCash | InvalidRequest | Conflict | Unavailable>
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Transfer, NotFound | SignatureRejected | Unavailable>
}>()("@bluechip/server/Withdrawals") {
  static readonly layer = Layer.effect(
    Withdrawals,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const { usdc } = deployment
      const live = yield* LiveEvents
      const events = yield* EventLog
      const audit = yield* AuditLog
      const balances = yield* AccountBalances
      const owners = yield* Accounts
      const operations = yield* OwnerOperations
      const signing = yield* SigningRequests
      const scope = yield* Effect.scope
      const analytics = yield* Analytics
      const reservations = yield* Reservations
      const sender = yield* Sender
      const ens = yield* EnsNames

      const toSigningRequest = Effect.fnUntraced(function*(row: SigningRequestRow) {
        return new SigningRequest({
          id: row.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(row),
          withdrawal: {
            amount: Usdc.make(BigInt(row.payload["amount"]!)),
            to: row.payload["to"] as Address,
            toName: row.payload["toName"] ?? null
          },
          deploysAccount: row.deploysAccount,
          expiresAt: row.expiresAt
        })
      })

      // Follows a sent withdrawal to its receipt, lets go of the cash its signing request held (after a restart, that
      // hold just runs out), then tells its owner and refreshes balances.
      const track = Effect.fnUntraced(
        function*(
          transferId: string,
          owner: Owner,
          passkey: OwnerPasskey,
          userOpHash: Hex,
          held: SigningRequestId | undefined
        ) {
          const outcome = yield* operations.wait(passkey, userOpHash).pipe(Effect.result)
          if (held !== undefined) yield* reservations.release(held)
          const settledAt = yield* DateTime.now
          // The withdrawal's end and its event (its notification is made from it), in one transaction.
          const row = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const [row] = yield* tx.update(transfers).set(
                outcome._tag === "Success"
                  ? {
                    status: outcome.success.success ? "confirmed" : "failed",
                    txHash: outcome.success.txHash,
                    settledAt
                  }
                  : { status: "failed", settledAt }
              ).where(and(eq(transfers.id, transferId as `transfer_${string}`), eq(transfers.status, "pending")))
                .returning()
              if (row !== undefined) {
                const transferId = row.id as TransferId
                yield* events.append(
                  tx,
                  row.status === "confirmed" ?
                    { _tag: "WithdrawalConfirmed", transferId, txHash: row.txHash! } :
                    {
                      _tag: "WithdrawalFailed",
                      transferId,
                      reason: row.txHash === null ? "notIncluded" : "reverted"
                    },
                  { userId: owner.id, account: owner.account }
                )
              }
              return row
            })
          ).pipe(Effect.orDie)
          if (row !== undefined) yield* events.wake

          if (row !== undefined) {
            const outcome = row.status === "confirmed" ? "sent" : "failed"
            yield* count(WithdrawalsMetric, { outcome })
            yield* recordMetric(WithdrawalsValue, usd(BigInt(row.amount ?? 0)), { outcome })
            const usd_bucket = usdBucket(usd(BigInt(row.amount ?? 0)))
            yield* analytics.capture(
              owner.id,
              outcome === "sent" ?
                { _tag: "withdrawal_sent", usd_bucket } :
                { _tag: "withdrawal_failed", usd_bucket, reason: row.txHash === null ? "not_included" : "reverted" },
              { id: row.id, at: settledAt }
            )
          }

          // Fresh balances before the events, so a client that refetches on them already sees the money gone.
          yield* balances.invalidate(owner.account as Hex)
          if (row !== undefined) {
            yield* live.publish(LiveEvent.cases.TransferUpdated.make({ transfer: toTransfer(row) }), owner.id)
          }
          yield* live.publish(LiveEvent.cases.PortfolioChanged.make({}), owner.id)
        },
        Effect.forkIn(scope),
        Effect.asVoid
      )

      const pending = yield* db.select().from(transfers)
        .where(and(eq(transfers.kind, "withdrawal"), eq(transfers.status, "pending"), isNotNull(transfers.userOpHash)))
        .pipe(Effect.orDie)
      for (const row of pending) {
        const passkey = yield* owners.ownerPasskey(row.userId as UserId)
        yield* track(
          row.id,
          { id: row.userId as UserId, account: row.from as Address },
          passkey,
          row.userOpHash as Hex,
          undefined
        )
      }

      const prepare = Effect.fn("Withdrawals.prepare")(function*(
        owner: Owner,
        input: {
          readonly requestId: string
          readonly to: string
          readonly amount: Usdc
          readonly acknowledged?: boolean | undefined
        }
      ) {
        // A name is resolved here, never taken from the browser: the address signed is the one found now.
        const named = isAddress(input.to, { strict: false }) ? null : yield* ens.resolve(input.to).pipe(
          Effect.catchTag("NotFound", () => Effect.fail(new InvalidRequest({ field: "to", problem: "invalid" })))
        )
        if (named?.source === "ethereumOnly" && input.acknowledged !== true) {
          return yield* new InvalidRequest({ field: "to", problem: "notAllowed" })
        }
        const to = getAddress(named?.address ?? input.to)
        const refused = [
          zeroAddress,
          getAddress(owner.account),
          ...assetsOf(deployment).map((asset) => getAddress(asset.token))
        ]
        if (refused.includes(to)) return yield* new InvalidRequest({ field: "to", problem: "notAllowed" })
        if (input.amount <= BigInt(0)) return yield* new InvalidRequest({ field: "amount", problem: "outOfRange" })

        const existing = yield* signing.findPrepared(
          owner,
          input.requestId,
          (payload) => payload["to"] === to && payload["amount"] === input.amount.toString()
        )
        if (Option.isSome(existing)) return yield* toSigningRequest(existing.value)

        const cash = yield* chain.use(
          "read cash",
          (client) =>
            client.readContract({
              address: usdc,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [owner.account as Hex]
            }).then((raw) => fromRaw(deployment, "USDC", raw, "down"))
        ).pipe(Effect.catch(() => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))))
        if (input.amount > cash) return yield* new InsufficientCash({ available: cash })

        const row = yield* signing.create(owner, {
          requestId: input.requestId,
          kind: "withdrawal",
          payload: { amount: input.amount.toString(), to, ...(named === null ? {} : { toName: named.name }) },
          calls: [{
            to: usdc,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "transfer",
              args: [to, toRaw(deployment, "USDC", input.amount, "down")]
            })
          }]
        })
        return yield* toSigningRequest(row)
      })

      const confirm = Effect.fn("Withdrawals.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "withdrawal", credential)

        // The cash it sends, held until its receipt so the agents' lanes don't spend it too. It was checked when
        // prepared, so it goes out whatever the agents hold now.
        yield* reservations.reserve(
          { holder: id, userId: owner.id, account: owner.account as Hex },
          [{ asset: "USDC", amount: BigInt(request.payload["amount"]!) }],
          DateTime.addDuration(yield* DateTime.now, sender.holdFor),
          { force: true }
        ).pipe(
          Effect.catchTag("ChainError", (error) => Effect.logWarning(`Withdrawal ${id}: nothing could be held`, error))
        )
        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "trade",
          priority: "yours"
        }).pipe(Effect.tapError(() => reservations.release(id)))

        // The withdrawal, its audit entry and its event, in one transaction.
        const row = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.insert(transfers).values({
              id: typeid("transfer").toString() as `transfer_${string}`,
              userId: owner.id as `user_${string}`,
              kind: "withdrawal",
              asset: "USDC",
              amount: BigInt(request.payload["amount"]!),
              from: owner.account,
              to: request.payload["to"]!,
              status: "pending",
              userOpHash,
              createdAt: yield* DateTime.now
            }).returning()
            yield* audit.record(tx, {
              userId: owner.id,
              actor: "user",
              via: "web",
              action: "withdrawal.send",
              target: { type: "transfer", id: row.id },
              outcome: "allowed",
              summary: `Withdrew ${formatDollars(row.amount)} of USDC`
            })
            yield* events.append(tx, {
              _tag: "WithdrawalSent",
              transferId: row.id as TransferId,
              asset: "USDC",
              amount: row.amount,
              userOpHash
            }, { userId: owner.id, account: owner.account })
            return row!
          })
        ).pipe(Effect.orDie)
        yield* events.wake

        yield* analytics.capture(owner.id, {
          _tag: "withdrawal_requested",
          usd_bucket: usdBucket(usd(row.amount))
        }, { id: row.id, at: row.createdAt })
        yield* track(row.id, owner, passkey, userOpHash, id)
        return toTransfer(row)
      })

      return Withdrawals.of({ prepare, confirm })
    })
  )
}
