import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { fromRaw, toRaw } from "@bluechip/chain/Units"
import { Billing, Checkout, type PaidPlan, Payment, termOf } from "@bluechip/domain/billing/Billing"
import { Conflict, InsufficientCash, type NotFound, type SignatureRejected, Unavailable } from "@bluechip/domain/Errors"
import type { PaymentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import type { PlanName } from "@bluechip/domain/plans/Plan"
import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { formatDollars } from "@bluechip/domain/policies/Format"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import { and, asc, desc, eq, gt, gte, isNotNull, isNull, lte, sql, sum } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { typeid } from "typeid-js"
import { decodeEventLog, encodeFunctionData, erc20Abi, type Hex, isAddressEqual, type Log } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { count, PaymentsMetric } from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Reservations } from "../intents/Reservations.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { userPlans } from "../plans/tables.ts"
import { Sender } from "../sending/Sender.ts"
import { OwnerOperations, type OwnerPasskey } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { trades } from "../trading/tables.ts"
import { billingPayments } from "./tables.ts"

type PaymentRow = typeof billingPayments.$inferSelect

const toPayment = (row: PaymentRow) =>
  new Payment({
    id: row.id as PaymentId,
    plan: row.plan,
    period: row.period,
    price: Usdc.make(row.price),
    credit: Usdc.make(row.credit),
    amount: Usdc.make(row.amount),
    from: row.from,
    until: row.until,
    status: row.status,
    createdAt: row.createdAt,
    paidAt: row.paidAt
  })

const RANK: Readonly<Record<PlanName, number>> = { free: 0, plus: 1, pro: 2 }

/**
 * Paying for a plan: prepaid in USDC from the account to bluechip's treasury Safe (the deployment's fee recipient),
 * a month or a year, with one Face ID; sponsored gas. `checkout` prices it (`termOf`) and prepares the transfer for
 * the passkey, `confirm` sends it, and its receipt decides: the exact amount reached the treasury, so the payment is
 * paid and the plan's assignment runs from its `from` to its `until` (`PlanPaid`, an audit entry); otherwise it failed
 * and nothing changed.
 */
export class Payments extends Context.Service<Payments, {
  readonly mine: (owner: Owner) => Effect.Effect<Billing>
  readonly checkout: (
    owner: Owner,
    input: { readonly requestId: string; readonly plan: PaidPlan; readonly period: BillingPeriod }
  ) => Effect.Effect<Checkout, Conflict | InsufficientCash | Unavailable>
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Payment, NotFound | Conflict | SignatureRejected | Unavailable>
}>()("@bluechip/server/Payments") {
  static readonly layer = Layer.effect(
    Payments,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const events = yield* EventLog
      const audit = yield* AuditLog
      const owners = yield* Accounts
      const operations = yield* OwnerOperations
      const signing = yield* SigningRequests
      const entitlements = yield* Entitlements
      const analytics = yield* Analytics
      const reservations = yield* Reservations
      const sender = yield* Sender
      const scope = yield* Effect.scope
      const treasury = deployment.fee.recipient

      // The paid plan that ends last, if it hasn't ended: what a new purchase follows or replaces.
      const paidInForce = Effect.fnUntraced(function*(userId: UserId, now: DateTime.Utc) {
        const [row] = yield* db.select().from(billingPayments).where(and(
          eq(billingPayments.userId, userId as `user_${string}`),
          eq(billingPayments.status, "paid"),
          gt(billingPayments.until, now)
        )).orderBy(desc(billingPayments.until)).limit(1).pipe(Effect.orDie)
        return row === undefined
          ? null
          : {
            id: row.id,
            plan: row.plan,
            price: Usdc.make(row.price),
            from: row.from,
            until: row.until,
            credited: Usdc.make(row.credited)
          }
      })

      const toCheckout = Effect.fnUntraced(function*(row: SigningRequestRow) {
        const { payload } = row
        return new Checkout({
          id: row.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(row),
          plan: payload["plan"] as PaidPlan,
          period: payload["period"] as BillingPeriod,
          price: Usdc.make(BigInt(payload["price"]!)),
          credit: Usdc.make(BigInt(payload["credit"]!)),
          amount: Usdc.make(BigInt(payload["amount"]!)),
          from: DateTime.makeUnsafe(payload["from"]!),
          until: DateTime.makeUnsafe(payload["until"]!),
          deploysAccount: row.deploysAccount,
          expiresAt: row.expiresAt
        })
      })

      // What the operation sent the treasury from the account, in USDC's own units.
      const sentToTreasury = (logs: ReadonlyArray<Log>, account: Hex) =>
        logs.reduce((total, log) => {
          if (!isAddressEqual(log.address, deployment.usdc)) return total
          try {
            const event = decodeEventLog({ abi: erc20Abi, data: log.data, topics: log.topics })
            if (event.eventName !== "Transfer") return total
            return isAddressEqual(event.args.from, account) && isAddressEqual(event.args.to, treasury) ?
              total + event.args.value :
              total
          } catch {
            return total
          }
        }, BigInt(0))

      // Follows a sent payment to its receipt: paid when exactly its amount reached the treasury, its plan assigned
      // in the same transaction; failed otherwise. Lets go of the cash it held.
      const track = Effect.fnUntraced(
        function*(row: PaymentRow, owner: Owner, passkey: OwnerPasskey, held: SigningRequestId | undefined) {
          const outcome = yield* operations.wait(passkey, row.userOpHash as Hex).pipe(Effect.result)
          if (held !== undefined) yield* reservations.release(held)
          const receipt = outcome._tag === "Success" ? outcome.success : undefined
          const landed = receipt !== undefined && receipt.success &&
            sentToTreasury(receipt.logs, owner.account as Hex) === toRaw(deployment, "USDC", row.amount, "down")
          const now = yield* DateTime.now
          const before = (yield* entitlements.resolve(owner.id)).plan.name

          const saved = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const [saved] = yield* tx.update(billingPayments)
                .set(landed ? { status: "paid", txHash: receipt.txHash, paidAt: now } : { status: "failed" })
                .where(and(eq(billingPayments.id, row.id), eq(billingPayments.status, "pending")))
                .returning()
              if (saved === undefined || !landed) return saved

              // The credit is spent: the payment it came from can't give it again.
              if (row.credits !== null && row.credit > BigInt(0)) {
                yield* tx.update(billingPayments)
                  .set({ credited: sql`${billingPayments.credited} + ${row.credit.toString()}` })
                  .where(eq(billingPayments.id, row.credits))
              }
              yield* tx.insert(userPlans).values({
                id: crypto.randomUUID(),
                userId: row.userId,
                plan: row.plan,
                version: 1,
                source: "billing",
                reason: `Paid for ${row.plan} for a ${row.period}`,
                from: row.from,
                until: row.until
              })
              yield* audit.record(tx, {
                userId: owner.id,
                actor: "user",
                via: "web",
                action: "plan.paid",
                target: { type: "payment", id: row.id },
                outcome: "allowed",
                summary: `Paid ${formatDollars(row.amount)} for ${row.plan} for a ${row.period}`
              })
              yield* events.append(tx, {
                _tag: "PlanPaid",
                paymentId: row.id as PaymentId,
                plan: row.plan,
                period: row.period,
                amount: Usdc.make(row.amount),
                from: row.from,
                until: row.until
              }, { userId: owner.id, account: owner.account })
              return saved
            })
          ).pipe(Effect.orDie)
          if (saved === undefined) return
          yield* count(PaymentsMetric, { plan: saved.plan, outcome: saved.status })
          if (saved.status !== "paid") return

          yield* events.wake
          yield* entitlements.invalidate(owner.id)
          const fact = { id: saved.id, at: now }
          yield* analytics.capture(owner.id, {
            _tag: "plan_paid",
            plan: saved.plan,
            period: saved.period,
            usd: Number(saved.amount) / 1e6
          }, fact)
          const startsNow = DateTime.isLessThanOrEqualTo(saved.from, now)
          if (startsNow && RANK[saved.plan] > RANK[before]) {
            yield* analytics.capture(owner.id, { _tag: "plan_upgraded", from: before, to: saved.plan }, {
              id: `${saved.id}:upgraded`,
              at: now
            })
          }
        },
        Effect.forkIn(scope),
        Effect.asVoid
      )

      const pending = yield* db.select().from(billingPayments)
        .where(and(eq(billingPayments.status, "pending"), isNotNull(billingPayments.userOpHash))).pipe(Effect.orDie)
      for (const row of pending) {
        const passkey = yield* owners.ownerPasskey(row.userId as UserId)
        yield* track(row, { id: row.userId as UserId, account: passkey.account as never }, passkey, undefined)
      }

      const mine = Effect.fn("Payments.mine")(function*(owner: Owner) {
        const now = yield* DateTime.now
        const user = owner.id as `user_${string}`
        const { plan } = yield* entitlements.resolve(owner.id)
        const [assigned] = yield* db.select().from(userPlans)
          .where(and(eq(userPlans.userId, user), lte(userPlans.from, now)))
          .orderBy(desc(userPlans.from)).limit(1).pipe(Effect.orDie)
        const [next] = yield* db.select().from(billingPayments).where(and(
          eq(billingPayments.userId, user),
          eq(billingPayments.status, "paid"),
          gt(billingPayments.from, now)
        )).orderBy(asc(billingPayments.from)).limit(1).pipe(Effect.orDie)
        const payments = yield* db.select().from(billingPayments).where(eq(billingPayments.userId, user))
          .orderBy(desc(billingPayments.createdAt)).pipe(Effect.orDie)
        // A switch fills as its sale and a buy for the same dollars: its buy alone counts.
        const [traded] = yield* db.select({ usdc: sum(trades.usdc) }).from(trades).where(and(
          eq(trades.userId, user),
          eq(trades.status, "filled"),
          isNull(trades.switchTo),
          gte(trades.settledAt, DateTime.subtract(now, { days: 30 }))
        )).pipe(Effect.orDie)

        return new Billing({
          plan: plan.name,
          until: plan.name === "free" ? null : assigned?.until ?? null,
          next: next === undefined ? null : { plan: next.plan, from: next.from, until: next.until },
          payments: payments.map(toPayment),
          traded: Usdc.make(BigInt(traded?.usdc ?? 0))
        })
      })

      const checkout = Effect.fn("Payments.checkout")(function*(
        owner: Owner,
        input: { readonly requestId: string; readonly plan: PaidPlan; readonly period: BillingPeriod }
      ) {
        const existing = yield* signing.findPrepared(
          owner,
          input.requestId,
          (payload) => payload["plan"] === input.plan && payload["period"] === input.period
        )
        if (Option.isSome(existing)) return yield* toCheckout(existing.value)

        // A payment still on its way decides what this one follows or credits: wait for its receipt.
        const [pending] = yield* db.select({ id: billingPayments.id }).from(billingPayments).where(and(
          eq(billingPayments.userId, owner.id as `user_${string}`),
          eq(billingPayments.status, "pending")
        )).limit(1).pipe(Effect.orDie)
        if (pending !== undefined) return yield* new Conflict({ reason: "paymentPending" })

        const now = yield* DateTime.now
        const paid = yield* paidInForce(owner.id, now)
        const term = termOf({ ...input, now, paid })
        const cash = yield* chain.use(
          "read cash",
          (client) =>
            client.readContract({
              address: deployment.usdc,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [owner.account as Hex]
            }).then((raw) => fromRaw(deployment, "USDC", raw, "down"))
        ).pipe(Effect.catch(() => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))))
        if (term.amount > cash) return yield* new InsufficientCash({ available: cash })

        const row = yield* signing.create(owner, {
          requestId: input.requestId,
          kind: "billing",
          payload: {
            plan: input.plan,
            period: input.period,
            price: term.price.toString(),
            credit: term.credit.toString(),
            ...(term.credit > BigInt(0) && paid !== null ?
              { credits: paid.id, creditedBefore: paid.credited.toString() } :
              {}),
            amount: term.amount.toString(),
            from: DateTime.formatIso(term.from),
            until: DateTime.formatIso(term.until)
          },
          calls: [{
            to: deployment.usdc,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "transfer",
              args: [treasury, toRaw(deployment, "USDC", term.amount, "down")]
            })
          }]
        })
        return yield* toCheckout(row)
      })

      const confirm = Effect.fn("Payments.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "billing", credential)
        const { payload } = request

        // Another payment sent since this one was priced may have taken the same credit, or decide what it follows.
        const [pending] = yield* db.select({ id: billingPayments.id }).from(billingPayments).where(and(
          eq(billingPayments.userId, owner.id as `user_${string}`),
          eq(billingPayments.status, "pending")
        )).limit(1).pipe(Effect.orDie)
        if (pending !== undefined) return yield* new Conflict({ reason: "paymentPending" })
        if (payload["credits"] !== undefined) {
          const [credited] = yield* db.select({ credited: billingPayments.credited }).from(billingPayments)
            .where(eq(billingPayments.id, payload["credits"] as `payment_${string}`)).pipe(Effect.orDie)
          if (credited?.credited.toString() !== payload["creditedBefore"]) {
            return yield* new Conflict({ reason: "staleUpdate" })
          }
        }
        const amount = BigInt(payload["amount"]!)

        // The cash it sends, held until its receipt so the agents' lanes don't spend it too.
        yield* reservations.reserve(
          { holder: id, userId: owner.id, account: owner.account as Hex },
          [{ asset: "USDC", amount }],
          DateTime.addDuration(yield* DateTime.now, sender.holdFor),
          { force: true }
        ).pipe(
          Effect.catchTag("ChainError", (error) => Effect.logWarning(`Payment ${id}: nothing could be held`, error))
        )
        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "owner",
          priority: "yours"
        }).pipe(Effect.tapError(() => reservations.release(id)))

        const [row] = yield* db.insert(billingPayments).values({
          id: typeid("payment").toString() as `payment_${string}`,
          userId: owner.id as `user_${string}`,
          plan: payload["plan"] as PaidPlan,
          period: payload["period"] as BillingPeriod,
          price: BigInt(payload["price"]!),
          credit: BigInt(payload["credit"]!),
          credits: (payload["credits"] ?? null) as `payment_${string}` | null,
          amount,
          from: DateTime.makeUnsafe(payload["from"]!),
          until: DateTime.makeUnsafe(payload["until"]!),
          status: "pending",
          userOpHash,
          createdAt: yield* DateTime.now
        }).returning().pipe(Effect.orDie)

        yield* track(row!, owner, passkey, id)
        return toPayment(row!)
      })

      return Payments.of({ mine, checkout, confirm })
    })
  )
}
