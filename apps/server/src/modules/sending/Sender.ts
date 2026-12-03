// The sender, between the lanes and the bundler: every operation is written to `user_operations` before it goes out
// (a restart follows it, never sends it twice), waits for one of its account's 4 slots (Alchemy's mempool takes 4
// pending operations from an unstaked sender, ERC-7562), and agents' and automations' operations wait for bluechip's
// rate (`SEND_RATE` a second) while safety, owner operations and your own trades go first. While the bundler is
// unhealthy only safety operations go, retrying. An operation with a deadline (its swaps') never waits for a slot past
// it. Following an operation reads its receipt (`Receipts`): included, or dropped once it is proven gone (the bundler
// doesn't hold it and its nonce can't take it), which releases its slot; anything less keeps it pending.
import type { ChainError } from "@bluechip/chain/ChainError"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { OperationKind, Payer } from "@bluechip/domain/gas/Gas"
import type { UserId } from "@bluechip/domain/Ids"
import { and, count, eq, sql } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as RateLimiter from "effect/persistence/RateLimiter"
import * as Schedule from "effect/Schedule"
import { getAddress, type Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import {
  count as countMetric,
  record,
  SenderSlotWait,
  SenderSubmitted,
  UserOpsLatency,
  UserOpsOutcome,
  UserOpsUnresolved
} from "../../platform/telemetry/Metrics.ts"
import { type BundleGas, Receipts } from "../chainwatch/Receipts.ts"
import type { Receipt } from "../signing/OwnerOperations.ts"
import { Bundlers } from "./Bundlers.ts"
import { userOperations } from "./tables.ts"

/** How many of one account's operations may be with the bundler at once. */
export const IN_FLIGHT_PER_ACCOUNT = 4

// An operation with a deadline stops waiting for a slot this long before it: the bundler needs time to include it.
const DEADLINE_MARGIN = Duration.seconds(30)

// Between two looks at an operation that is neither included nor gone.
const FOLLOW_AGAIN = Duration.seconds(5)

/** Who an operation is for, which decides who goes first when bluechip is throttled. */
export type Priority = "safety" | "yours" | "agent" | "automation"

/** An operation, signed, ready to send. */
export interface Outgoing {
  readonly userId: UserId
  readonly account: Hex
  readonly lane: number | null
  readonly nonce: bigint
  readonly hash: Hex
  readonly kind: OperationKind
  readonly priority: Priority
  readonly payer: Payer
  readonly maxUsd: number
  /** The latest it is worth sending (its swaps' deadline): it waits for a slot until shortly before. */
  readonly deadline?: DateTime.Utc | undefined
  /** Hands it to the bundler. */
  readonly send: Effect.Effect<unknown, ChainError>
}

/** The operation couldn't go out: the bundler refused it, isn't healthy, or no slot freed in time. */
export class SendFailed extends Data.TaggedError("SendFailed")<{
  readonly reason: "refused" | "bundlerDown" | "noSlot"
  readonly cause?: unknown
}> {}

/** What following an operation found. */
export type Followed =
  | {
    readonly _tag: "Included"
    readonly included: Extract<DomainEvent, { readonly _tag: "UserOperationIncluded" }>
    readonly receipt: Receipt
    readonly bundle: BundleGas
  }
  | { readonly _tag: "Dropped" }

/** Sends and follows operations. */
export class Sender extends Context.Service<Sender, {
  /** Sends the operation once (a second call for the same hash sends nothing) and returns once the bundler has it. */
  readonly submit: (operation: Outgoing) => Effect.Effect<void, SendFailed>
  /**
   * Follows a sent operation to its receipt, or to being dropped: only once it is proven gone. While neither, it keeps
   * following, however long that takes.
   */
  readonly follow: (hash: Hex) => Effect.Effect<Followed>
  /**
   * How long what an operation holds (cash, shares, gas) should last: its longest wait for a slot, its receipt's and a
   * margin. Holds are released at the receipt; this only bounds one whose holder stopped.
   */
  readonly holdFor: Duration.Duration
}>()("@bluechip/server/Sender") {
  static readonly layer = Layer.effect(
    Sender,
    Effect.gen(function*() {
      const db = yield* Database
      const bundlers = yield* Bundlers
      const receipts = yield* Receipts
      const limiter = yield* RateLimiter.RateLimiter
      const rate = yield* Config.Int("SEND_RATE").pipe(Config.withDefault(50))
      // How long an operation waits for a slot before it is given back to its caller.
      const slotWait = Duration.fromInputUnsafe(
        yield* Config.Duration("SEND_SLOT_WAIT").pipe(Config.withDefault("10 minutes"))
      )
      const receiptWait = Duration.fromInputUnsafe(
        yield* Config.Duration("RECEIPT_WAIT").pipe(Config.withDefault("2 minutes"))
      )
      const holdFor = Duration.sum(Duration.sum(slotWait, receiptWait), Duration.minutes(5))

      // Ends the operation's row; what it was, for its metrics.
      const end = (hash: Hex, changes: Partial<typeof userOperations.$inferInsert>) =>
        Effect.flatMap(
          DateTime.now,
          (now) =>
            db.update(userOperations).set({ endedAt: now, ...changes }).where(eq(userOperations.hash, hash))
              .returning({ kind: userOperations.kind, lane: userOperations.lane, sentAt: userOperations.sentAt })
              .pipe(Effect.orDie, Effect.map(([row]) => row))
        )

      // A slot of the account's 4, taken under the account's lock so two lanes don't both take the last.
      const takeSlot = (operation: Outgoing) =>
        db.transaction((tx) =>
          Effect.gen(function*() {
            const account = getAddress(operation.account)
            yield* tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sender:${account}`}))`)
            const [inFlight] = yield* tx.select({ count: count() }).from(userOperations)
              .where(and(eq(userOperations.account, account), eq(userOperations.status, "sent")))
            if ((inFlight?.count ?? 0) >= IN_FLIGHT_PER_ACCOUNT) return false
            yield* tx.update(userOperations).set({ status: "sent", sentAt: yield* DateTime.now })
              .where(and(eq(userOperations.hash, operation.hash), eq(userOperations.status, "queued")))
            return true
          })
        ).pipe(Effect.orDie)

      const submitted = (operation: Outgoing, outcome: string) =>
        countMetric(SenderSubmitted, { kind: operation.kind, priority: operation.priority, outcome })

      const submit = Effect.fn("Sender.submit")(function*(operation: Outgoing) {
        yield* Effect.annotateCurrentSpan({ "user_op.hash": operation.hash, "user.id": operation.userId })
        const now = yield* DateTime.now
        const [written] = yield* db.insert(userOperations).values({
          hash: operation.hash,
          userId: operation.userId as `user_${string}`,
          account: getAddress(operation.account),
          lane: operation.lane,
          nonce: operation.nonce,
          kind: operation.kind,
          payer: operation.payer,
          maxUsd: operation.maxUsd,
          status: "queued",
          createdAt: now
        }).onConflictDoNothing().returning({ hash: userOperations.hash }).pipe(Effect.orDie)
        // Written before, by a run that stopped: it may have gone out, so it is followed, not sent again.
        if (written === undefined) return yield* submitted(operation, "replayed")

        if (operation.priority !== "safety" && !(yield* bundlers.healthy)) {
          yield* end(operation.hash, { status: "failed", reason: "bundlerDown" })
          yield* submitted(operation, "bundler_down")
          return yield* new SendFailed({ reason: "bundlerDown" })
        }
        if (operation.priority === "agent" || operation.priority === "automation") {
          yield* limiter.consume({ key: "send", limit: rate, window: "1 second", onExceeded: "delay" }).pipe(
            Effect.orElseSucceed(() => undefined)
          )
        }

        // Never past its deadline: an operation sent after it would only revert.
        const untilDeadline = operation.deadline === undefined ?
          slotWait :
          Duration.subtract(DateTime.distance(yield* DateTime.now, operation.deadline), DEADLINE_MARGIN)
        const wait = Duration.max(Duration.zero, Duration.min(slotWait, untilDeadline))
        const [waited, slotted] = yield* takeSlot(operation).pipe(
          Effect.repeat({ until: (taken) => taken, schedule: Schedule.spaced("1 second") }),
          Effect.timeoutOrElse({ duration: wait, orElse: () => Effect.succeed(false) }),
          Effect.timed
        )
        yield* record(SenderSlotWait, Duration.toSeconds(waited), { priority: operation.priority })
        if (!slotted) {
          yield* end(operation.hash, { status: "failed", reason: "noSlot" })
          yield* submitted(operation, "no_slot")
          return yield* new SendFailed({ reason: "noSlot" })
        }

        // Safety operations keep trying while the bundler is down; anything else is refused once.
        const sent = yield* operation.send.pipe(
          operation.priority === "safety"
            ? Effect.retry({ schedule: Schedule.exponential("1 second"), times: 8 })
            : (effect) => effect,
          Effect.result
        )
        if (sent._tag === "Failure") {
          yield* end(operation.hash, { status: "failed", reason: "refused" })
          yield* submitted(operation, "refused")
          return yield* new SendFailed({ reason: "refused", cause: sent.failure.cause })
        }
        yield* submitted(operation, "sent")
      })

      // An operation not included yet is dropped only once it is proven gone; one whose receipt or whereabouts can't
      // be read (an RPC error, a slow bundler) is still pending.
      const isGone = Effect.fnUntraced(function*(hash: Hex) {
        const [row] = yield* db.select({
          account: userOperations.account,
          nonce: userOperations.nonce,
          kind: userOperations.kind,
          lane: userOperations.lane
        }).from(userOperations).where(eq(userOperations.hash, hash)).pipe(Effect.orDie)
        // Not one of bluechip's: nothing says where it is, so it isn't waited for.
        if (row === undefined) return true

        const gone = yield* receipts.gone({ hash, account: row.account as Hex, nonce: row.nonce }).pipe(
          Effect.catchTag(
            "ChainError",
            (error) => Effect.as(Effect.logWarning(`Operation ${hash}: where it is couldn't be read`, error), false)
          )
        )
        if (!gone) {
          yield* countMetric(UserOpsUnresolved, { kind: row.kind, executor: row.lane === null ? "owner" : "agent" })
        }
        return gone
      })

      const follow = Effect.fn("Sender.follow")(function*(hash: Hex) {
        yield* Effect.annotateCurrentSpan("user_op.hash", hash)
        for (;;) {
          const followed = yield* receipts.await(hash).pipe(Effect.result)
          if (followed._tag === "Success") {
            const { bundle, included, receipt } = followed.success
            const ended = yield* end(hash, {
              status: "included",
              txHash: included.txHash,
              blockNumber: included.blockNumber
            })
            if (ended !== undefined) {
              const executor = ended.lane === null ? "owner" : "agent"
              yield* countMetric(UserOpsOutcome, {
                kind: ended.kind,
                executor,
                outcome: receipt.success ? "included" : "reverted"
              })
              if (ended.sentAt !== null) {
                const seconds = (DateTime.toEpochMillis(yield* DateTime.now) - DateTime.toEpochMillis(ended.sentAt)) /
                  1000
                yield* record(UserOpsLatency, Math.max(0, seconds), { kind: ended.kind, executor })
              }
            }
            return { _tag: "Included", included, receipt, bundle } satisfies Followed
          }

          if (yield* isGone(hash)) break
          yield* Effect.logWarning(
            `Operation ${hash}: not included yet, and not gone; still following`,
            followed.failure
          )
          yield* Effect.sleep(FOLLOW_AGAIN)
        }

        const dropped = yield* end(hash, { status: "dropped", reason: "notIncluded" })
        if (dropped !== undefined) {
          const executor = dropped.lane === null ? "owner" : "agent"
          yield* countMetric(UserOpsOutcome, { kind: dropped.kind, executor, outcome: "dropped" })
        }
        return { _tag: "Dropped" } satisfies Followed
      })

      return Sender.of({ submit, follow, holdFor })
    })
  )
}
