import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { ChainError } from "@bluechip/chain/ChainError"
import { ethPriceOrNull } from "@bluechip/chain/market/Prices"
import { refusalFrom } from "@bluechip/chain/policies/Refusals"
import { Conflict, NotFound, SignatureRejected, Unavailable } from "@bluechip/domain/Errors"
import type { Payer } from "@bluechip/domain/gas/Gas"
import type { Address, IntentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { type IntentStatus, isEnded, type WaitReason } from "@bluechip/domain/intents/Intent"
import { Trade } from "@bluechip/domain/trading/Trade"
import { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import { and, count as countRows, eq, sql } from "drizzle-orm"
import * as Array from "effect/Array"
import * as ClusterSchema from "effect/cluster/ClusterSchema"
import * as Entity from "effect/cluster/Entity"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Rpc from "effect/rpc/Rpc"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as DurableClock from "effect/workflow/DurableClock"
import * as Workflow from "effect/workflow/Workflow"
import { typeid } from "typeid-js"
import { concat, type Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { inGroup } from "../../platform/engine/ShardGroups.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { events as eventsTable } from "../../platform/eventlog/tables.ts"
import { BatchesWavesSent, count, GasPaid, record, UserOpsResent } from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { contractsOf, type SessionRow } from "../agents/AgentSessions.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { GasPolicy } from "../gas/GasPolicy.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { Sender } from "../sending/Sender.ts"
import type { Receipt } from "../signing/OwnerOperations.ts"
import type { TradeRow } from "../trading/TradeLedger.ts"
import { TradeLedger } from "../trading/TradeLedger.ts"
import { Trades } from "../trading/Trades.ts"
import { AgentExecutor, type Decided } from "./AgentExecutor.ts"
import { type IntentRow, IntentStore, spanAttributesOf } from "./IntentStore.ts"
import { type Need, Reservations } from "./Reservations.ts"

// Waits that hold for every leg of an operation alike: the legs wait together instead of trying one by one.
const TOGETHER: ReadonlyArray<WaitReason> = ["dayEnding", "pricesPaused", "pricesStale", "noGas"]

// Intents not decided yet, or deciding again.
const PENDING: ReadonlyArray<IntentStatus> = ["proposed", "waiting", "deciding"]

// How long a dropped operation waits before it's decided and sent again.
const RESEND_SECONDS = 5

// How soon an operation that found no slot before its deadline is decided again, with fresh routes.
const NO_SLOT_RETRY = { seconds: 15 }

// How soon an operation whose gas couldn't be priced (ETH's price, the fees) is decided again.
const UNPRICED_RETRY = { minutes: 1 }

// How soon an intent short of cash or shares is decided again: another lane's operation lands within seconds.
const SHORT_RETRY = { seconds: 30 }

// An operation's gas hold is keyed by its first leg's intent.
const gasKeyOf = (row: IntentRow) => `intent:${row.id}`

/**
 * The desk an intent runs on: its account's lane (an agent's own nonce sequence), or the owner's key for your own
 * trades. Lanes of one account run in parallel; each runs one operation at a time.
 */
export const deskOf = (intent: { readonly userId: string; readonly lane: number | null }): string =>
  `${intent.userId}:${intent.lane === null ? "owner" : intent.lane}`

/** What one step of an intent left to do: nothing, or decide it again at `until`. */
export const StepResult = Schema.TaggedUnion({
  Done: {},
  WaitUntil: { until: Schema.DateTimeUtc }
})

export type StepResult = typeof StepResult.Type

/**
 * One lane's trading desk: an entity per account and lane (`deskOf`), so each lane's intents are decided and sent one
 * at a time while the account's lanes run side by side; the reservation book keeps two lanes from spending the same
 * cash or shares. `Step` runs one intent as far as
 * it can go now; `Send` sends a trade you signed with your passkey. A send is never replayed after a restart: the
 * passkey's signature is claimed once.
 */
export const AccountDesk = Entity.make("AccountDesk", [
  Rpc.make("Step", { payload: { intentId: Schema.String }, success: StepResult })
    .annotate(ClusterSchema.Persisted, true),
  Rpc.make("Send", {
    payload: {
      userId: Schema.String,
      account: Schema.String,
      signingRequestId: Schema.String,
      credential: AuthenticationCredential
    },
    success: Trade,
    error: Schema.Union([NotFound, Conflict, SignatureRejected, Unavailable])
  })
]).annotate(...inGroup("trading"))

/**
 * The desk's handler: steps run one at a time per account. A step runs one agent intent as far as it can go now:
 * cancelled when its agent is no longer trading, expired when it waited too long, otherwise decided against the
 * agent's policies and, when it passes, sent by the agent's key and followed to its fill. An intent of a plan of
 * several trades goes out with the other legs of its wave in one operation, after the plan's earlier operations.
 * Every step is saved first, so running it again after a restart picks up where it stopped.
 */
export const AccountDeskLive = AccountDesk.toLayer(Effect.gen(function*() {
  const intents = yield* IntentStore
  const agentStore = yield* AgentStore
  const accounts = yield* Accounts
  const executor = yield* AgentExecutor
  const ledger = yield* TradeLedger
  const trades = yield* Trades
  const reservations = yield* Reservations
  const sender = yield* Sender
  const gas = yield* GasPolicy
  const entitlements = yield* Entitlements
  const events = yield* EventLog
  const chain = yield* ChainClient
  const db = yield* Database
  const deployment = yield* ChainDeployment
  const done: StepResult = StepResult.cases.Done.make({})
  const waitUntil = (until: DateTime.Utc): StepResult => StepResult.cases.WaitUntil.make({ until })
  const earliest = (results: ReadonlyArray<StepResult>): StepResult =>
    results.reduce<StepResult>(
      (soonest, result) =>
        result._tag === "WaitUntil" && (soonest._tag === "Done" || DateTime.isLessThan(result.until, soonest.until)) ?
          result :
          soonest,
      done
    )

  // The intents sent in `row`'s operation: its own, or every leg of its plan that went with it.
  const operationOf = Effect.fnUntraced(function*(row: IntentRow) {
    if (row.batchId === null) return [row]
    return (yield* intents.batch(row.userId, row.batchId)).filter((other) => other.userOpHash === row.userOpHash)
  })

  // How often an intent was sent: its `IntentSent` events.
  const sendsOf = Effect.fnUntraced(function*(row: IntentRow) {
    const [sent] = yield* db.select({ n: countRows() }).from(eventsTable).where(and(
      eq(eventsTable.userId, row.userId),
      eq(eventsTable.type, "IntentSent"),
      sql`${eventsTable.payload}->>'intentId' = ${row.id}`
    )).pipe(Effect.orDie)
    return sent?.n ?? 0
  })

  // An operation the bundler dropped (never included) the first time it was sent: its trades failed, its intents
  // proposed again, to be decided and signed by the agent's key with fresh fees. A second drop fails them.
  const resend = Effect.fnUntraced(function*(operation: ReadonlyArray<IntentRow>, account: Hex) {
    const first = operation[0]!
    const failed = yield* db.transaction((tx) =>
      Effect.gen(function*() {
        yield* gas.release(gasKeyOf(first))
        const failed: Array<TradeRow> = []
        for (const sent of operation) {
          if (isEnded(sent.status)) continue
          const trade = sent.tradeId === null ? undefined : yield* ledger.row(sent.tradeId)
          const saved = trade === undefined ? undefined : yield* ledger.settle(tx, trade, account, undefined)
          if (saved !== undefined) failed.push(saved)
          yield* intents.advance(sent, { _tag: "Dropped" }, { userOpHash: null, tradeId: null })
        }
        return failed
      })
    ).pipe(Effect.catchTag("SqlError", Effect.die))
    for (const trade of failed) yield* ledger.told(trade, account, undefined)
    for (const sent of operation) yield* reservations.release(sent.id as IntentId)
    yield* count(UserOpsResent, {})
    return waitUntil(DateTime.add(yield* DateTime.now, { seconds: RESEND_SECONDS }))
  })

  // Follows a sent operation to its receipt, records each of its trades (the operation's gas shared between them),
  // and ends their intents; one dropped the first time is sent again.
  const finish = Effect.fnUntraced(function*(operation: ReadonlyArray<IntentRow>, account: Hex) {
    const first = operation[0]!
    const followed = yield* sender.follow(first.userOpHash as Hex)
    if (followed._tag === "Dropped" && first.executor === "agent" && (yield* sendsOf(first)) <= 1) {
      return yield* resend(operation, account)
    }

    // What its gas was charged against its payer's month, each trade with its share of it, and each intent's end, in
    // one transaction: a restart never finds a trade settled without its event or its gas.
    const ethUsd = yield* ethPriceOrNull(chain)
    const { paid, settled } = yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const paid = followed._tag === "Included" ?
          yield* gas.record(tx, {
            userId: first.userId as UserId,
            key: gasKeyOf(first),
            account: account as Address,
            included: followed.included,
            bundle: followed.bundle,
            ethUsd
          }) :
          undefined
        if (paid === undefined) yield* gas.release(gasKeyOf(first))
        const receipt: Receipt | undefined = followed._tag === "Included" && paid !== undefined ?
          {
            ...followed.receipt,
            gas: { wei: paid.wei, usd: paid.usd, paidBy: paid.payer === "sponsored" ? "sponsor" : "account" }
          } :
          undefined

        // Every trade the operation sent reads its own part of the receipt, so each is told only what it moved.
        const sentTrades: Array<TradeRow | undefined> = []
        for (const sent of operation) {
          sentTrades.push(sent.tradeId === null ? undefined : yield* ledger.row(sent.tradeId))
        }
        const traded = sentTrades.filter((trade) => trade !== undefined)
        const shares = receipt && ledger.receiptsOf(receipt, traded, account)

        const settled: Array<{ readonly trade: TradeRow; readonly receipt: Receipt | undefined }> = []
        for (const [index, sent] of operation.entries()) {
          if (isEnded(sent.status)) continue
          let row = sent
          // Stopped between sending and saving that the bundler took it: a receipt says it did.
          if (row.status === "sending" && receipt !== undefined) {
            row = yield* intents.advance(row, { _tag: "Accepted" })
          }
          const trade = sentTrades[index]
          const share = trade === undefined ? undefined : shares?.[traded.indexOf(trade)]
          const saved = trade === undefined ? undefined : yield* ledger.settle(tx, trade, account, share)
          const status = saved?.status ?? (receipt?.success === true ? "filled" : "failed")
          yield* intents.advance(row, { _tag: status === "filled" ? "Filled" : "Failed" })
          if (saved !== undefined) settled.push({ trade: saved, receipt: share })
        }
        return { paid, settled }
      })
    ).pipe(Effect.catchTag("SqlError", Effect.die))

    if (paid?.usd != null) yield* record(GasPaid, paid.usd, { kind: "trade", payer: paid.payer })
    for (const { receipt: share, trade } of settled) yield* ledger.told(trade, account, share)
    for (const sent of operation) {
      if (!isEnded(sent.status)) yield* reservations.release(sent.id as IntentId)
    }
    yield* events.wake
    return done
  })

  // An intent that asks you first (your own, an automation's that asks, or one the assistant held after reading text
  // from outside bluechip) goes to your approvals; an agent's is cancelled instead when the agent can't trade.
  const ask = Effect.fnUntraced(function*(row: IntentRow) {
    if (row.status !== "proposed") return done
    if (row.agentId !== null && !(yield* agentStore.tradingState(row.agentId)).canTrade) {
      yield* intents.advance(row, { _tag: "Cancelled" }).pipe(Effect.ignore)
      return done
    }
    const deciding = yield* intents.advance(row, { _tag: "Decide" })
    const because = row.executor === "owner" ? "owner" : row.source === "automation" ? "automation" : "outsideText"
    yield* intents.advance(deciding, { _tag: "Decided", decision: { _tag: "Ask", because } }, {
      expiresAt: DateTime.add(yield* DateTime.now, { hours: 6 })
    })
    return done
  })

  // Signs one operation for every leg decided together, records a trade per leg, sends it and follows it to its fill.
  const send = Effect.fnUntraced(function*(
    rows: ReadonlyArray<IntentRow>,
    decided: Decided,
    context: { readonly agentId: string; readonly address: Hex; readonly session: SessionRow }
  ) {
    const now = yield* DateTime.now

    // What the operation spends, held for it: if another lane holds it, wait for that one to land.
    const needs = rows.map((row) =>
      row.leg.side === "buy"
        ? { asset: "USDC" as const, amount: "usdc" in row.leg.amount ? row.leg.amount.usdc : BigInt(0) }
        : { asset: row.leg.symbol, amount: "shares" in row.leg.amount ? row.leg.amount.shares : BigInt(0) }
    )
    const totals = new Map<string, bigint>()
    for (const need of needs) totals.set(need.asset, (totals.get(need.asset) ?? BigInt(0)) + need.amount)
    const first = rows[0]!
    const holdUntil = DateTime.addDuration(now, sender.holdFor)
    const held = yield* reservations.reserve(
      { holder: first.id as IntentId, userId: first.userId as UserId, account: context.address },
      [...totals].map(([asset, amount]) => ({ asset: asset as Need["asset"], amount })),
      holdUntil
    )
    if (held._tag === "Short") {
      const until = DateTime.add(now, SHORT_RETRY)
      const decision = {
        _tag: "Wait" as const,
        reason: held.asset === "USDC" ? "cash" as const : "shares" as const,
        until
      }
      for (const row of rows) yield* intents.advance(row, { _tag: "Decided", decision }, { retryAt: until })
      return waitUntil(until)
    }
    for (const [index, row] of rows.entries()) yield* intents.routed(row, decided.routes![index]!)

    // Who pays its gas, holding the most it can cost against the month when sponsored: priced at the market's fees
    // with its L1 fee, never at nothing, so it waits while that can't be read.
    const gasLimits = decided.gas!.callGasLimit + decided.gas!.verificationGasLimit + decided.gas!.preVerificationGas
    const maxUsd = (payer: Payer) =>
      gas.maxUsd({
        gasLimits,
        maxFeePerGas: decided.maxFeePerGas ?? BigInt(0),
        data: concat(decided.calls!.map((call) => call.data)),
        payer
      })
    const priced = yield* Effect.all([maxUsd("sponsored"), maxUsd("usdc")]).pipe(Effect.result)
    if (priced._tag === "Failure") {
      yield* Effect.logWarning(`Intents ${rows.map((row) => row.id)}: their gas couldn't be priced`, priced.failure)
      yield* reservations.release(first.id as IntentId)
      const until = DateTime.add(now, UNPRICED_RETRY)
      const decision = { _tag: "Wait" as const, reason: "unavailable" as const, until }
      for (const row of rows) yield* intents.advance(row, { _tag: "Decided", decision }, { retryAt: until })
      return waitUntil(until)
    }
    const [sponsoredUsd, ownUsd] = priced.success
    const paying = yield* gas.decide({
      userId: first.userId as UserId,
      key: gasKeyOf(first),
      kind: "trade",
      maxUsd: sponsoredUsd,
      until: holdUntil
    })
    if (paying._tag === "Wait") {
      yield* reservations.release(first.id as IntentId)
      const decision = { _tag: "Wait" as const, reason: paying.reason, until: paying.until }
      for (const row of rows) yield* intents.advance(row, { _tag: "Decided", decision }, { retryAt: paying.until })
      return waitUntil(paying.until)
    }

    // Circle's paymaster takes the gas from the same cash: held with what the legs spend, or a buy of everything
    // fails once its gas is taken.
    if (paying.payer === "usdc") {
      const gasUsdc = BigInt(Math.ceil(ownUsd * 1e6))
      totals.set("USDC", (totals.get("USDC") ?? BigInt(0)) + gasUsdc)
      const withGas = yield* reservations.reserve(
        { holder: first.id as IntentId, userId: first.userId as UserId, account: context.address },
        [...totals].map(([asset, amount]) => ({ asset: asset as Need["asset"], amount })),
        holdUntil
      )
      if (withGas._tag === "Short") {
        yield* reservations.release(first.id as IntentId)
        yield* gas.release(gasKeyOf(first))
        const until = DateTime.add(now, SHORT_RETRY)
        const decision = { _tag: "Wait" as const, reason: "cash" as const, until }
        for (const row of rows) yield* intents.advance(row, { _tag: "Decided", decision }, { retryAt: until })
        return waitUntil(until)
      }
    }

    const signed = yield* executor.sign(context.agentId, context.session, decided.calls!, decided.gas!, paying.payer)
    const recorded: Array<{ readonly row: IntentRow; readonly trade: TradeRow }> = []
    for (const [index, row] of rows.entries()) {
      const quote = decided.quotes![index]!
      const trade = yield* ledger.record({
        id: typeid("trade").toString() as `trade_${string}`,
        userId: row.userId,
        intentId: row.id,
        agentId: context.agentId as `agent_${string}`,
        source: "agent",
        symbol: quote.symbol,
        side: quote.side,
        switchTo: row.leg.side === "switch" ? row.leg.to : null,
        status: "confirming",
        usdc: quote.usdc,
        shares: quote.shares,
        price: quote.price,
        reference: quote.reference.price,
        referenceStatus: quote.reference.status,
        gapBps: quote.gapBps,
        bluechipFee: decided.routes![index]!.plan.fee?.usdc ?? BigInt(0),
        feeBps: decided.routes![index]!.plan.fee?.bps ?? 0,
        userOpHash: signed.hash,
        createdAt: now
      })
      const sending = yield* intents.advance(
        row,
        { _tag: "Decided", decision: decided.decision },
        { userOpHash: signed.hash, tradeId: trade.id }
      )
      recorded.push({ row: sending, trade })
    }

    const sent = yield* sender.submit({
      userId: first.userId as UserId,
      account: context.address,
      lane: first.lane,
      nonce: signed.nonce,
      hash: signed.hash,
      kind: "trade",
      priority: first.source === "automation" ? "automation" : "agent",
      payer: paying.payer,
      maxUsd: paying.payer === "sponsored" ? sponsoredUsd : ownUsd,
      // Its swaps' earliest deadline: past it, the operation would only revert.
      deadline: decided.routes!.map((route) => route.plan.route.deadline).reduce((soonest, deadline) =>
        DateTime.isLessThan(deadline, soonest) ? deadline : soonest
      ),
      send: signed.send
    }).pipe(Effect.result)
    if (sent._tag === "Failure" && sent.failure.reason === "noSlot") {
      // Its routes are past their time: nothing went out, so its legs are decided again with fresh ones.
      yield* gas.release(gasKeyOf(first))
      yield* reservations.release(first.id as IntentId)
      const failed = yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const failed: Array<TradeRow> = []
          for (const { row, trade } of recorded) {
            const saved = yield* ledger.settle(tx, trade, context.address, undefined)
            if (saved !== undefined) failed.push(saved)
            yield* intents.advance(row, { _tag: "Dropped" }, { userOpHash: null, tradeId: null })
          }
          return failed
        })
      ).pipe(Effect.catchTag("SqlError", Effect.die))
      for (const trade of failed) yield* ledger.told(trade, context.address, undefined)
      return waitUntil(DateTime.add(yield* DateTime.now, NO_SLOT_RETRY))
    }
    if (sent._tag === "Failure") {
      // Refused at the door (nothing was spent): said as the policy that refused it when one did.
      const refusal = refusalFrom(deployment, contractsOf(context.session), sent.failure.cause)
      yield* gas.release(gasKeyOf(first))
      // The bundler's own reason is the failure's cause (Namera's `Rejected`: its EntryPoint code, revert and
      // message); the failure itself carries none, so it's what gets logged.
      const cause = sent.failure.cause
      yield* Effect.logWarning(
        `Intents ${rows.map((row) => row.id)}: the bundler refused the agent's operation`,
        cause instanceof Error ? { ...cause, name: cause.name, message: cause.message } : { cause: String(cause) }
      )
      yield* reservations.release(first.id as IntentId)
      const failed = yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const failed: Array<TradeRow> = []
          for (const { row, trade } of recorded) {
            const saved = yield* ledger.settle(tx, trade, context.address, undefined)
            if (saved !== undefined) failed.push(saved)
            yield* intents.advance(
              row,
              { _tag: "Failed" },
              refusal === undefined ? {} : { decision: { _tag: "Refused", ...refusal } }
            )
          }
          return failed
        })
      ).pipe(Effect.catchTag("SqlError", Effect.die))
      for (const trade of failed) yield* ledger.told(trade, context.address, undefined)
      return done
    }

    const accepted = []
    for (const { row } of recorded) {
      accepted.push(yield* intents.advance(row, { _tag: "Accepted" }))
      yield* events.write({
        _tag: "IntentSent",
        intentId: row.id as IntentId,
        lane: row.lane,
        userOpHash: signed.hash,
        payer: paying.payer
      }, { userId: row.userId as UserId, account: context.address as Address })
    }
    return yield* finish(accepted, context.address)
  })

  // Decides `rows` (one agent's legs, one per stock) together and sends them in one operation when they pass. A wait
  // that holds for every leg keeps them waiting together; anything else that stops a batch (a refusal, one leg over
  // the largest trade, gas, Base not answering) decides each leg on its own instead, so one leg doesn't hold the rest.
  const run: (
    rows: ReadonlyArray<IntentRow>,
    context: { readonly agentId: string; readonly address: Hex; readonly session: SessionRow }
  ) => Effect.Effect<StepResult, ChainError | Conflict> = Effect.fnUntraced(function*(rows, context) {
    const now = yield* DateTime.now
    const live: Array<IntentRow> = []
    for (const row of rows) {
      if (row.status === "waiting" && row.expiresAt !== null && DateTime.isLessThan(row.expiresAt, now)) {
        yield* intents.advance(row, { _tag: "Expired" }).pipe(Effect.ignore)
      } else {
        live.push(row)
      }
    }
    if (live.length === 0) return done

    // Decided by another leg's step already, and not due yet.
    const due = (row: IntentRow) =>
      row.status !== "waiting" || row.retryAt === null || DateTime.isLessThan(row.retryAt, now)
    if (!live.some(due)) return earliest(live.map((row) => waitUntil(row.retryAt!)))

    const deciding: Array<IntentRow> = []
    for (const row of live) {
      deciding.push(
        row.status === "deciding"
          ? row
          : yield* intents.advance(row, { _tag: "Decide" }, { sessionId: context.session.id })
      )
    }
    const decided = yield* executor.decide({
      agentId: context.agentId,
      account: context.address,
      session: context.session,
      legs: deciding.map((row) => row.leg),
      mayPayUsdc: yield* gas.mayPayUsdc(deciding[0]!.userId as UserId),
      feeBps: yield* entitlements.feeBps(deciding[0]!.userId as UserId)
    })
    const decision = decided.decision

    if (decision._tag === "Passes") {
      if (deciding.length > 1) yield* count(BatchesWavesSent, { outcome: "sent" })
      return yield* send(deciding, decided, context)
    }
    if (decision._tag === "Wait" && (deciding.length === 1 || TOGETHER.includes(decision.reason))) {
      for (const row of deciding) {
        yield* intents.advance(row, { _tag: "Decided", decision }, { retryAt: decision.until })
      }
      return waitUntil(decision.until)
    }
    if (deciding.length === 1) {
      const approval = decision._tag === "OverLargestTrade"
      yield* intents.advance(
        deciding[0]!,
        { _tag: "Decided", decision },
        approval ? { expiresAt: DateTime.add(now, { hours: 6 }) } : {}
      )
      return done
    }

    yield* Effect.logInfo(`Intents ${deciding.map((row) => row.id)}: not sent together (${decision._tag}), one by one`)
    yield* count(BatchesWavesSent, { outcome: "split" })
    const results: Array<StepResult> = []
    for (const row of deciding) results.push(yield* run([row], context))
    return earliest(results)
  })

  const step = Effect.fn("AccountDesk.step")(function*(intentId: string) {
    yield* Effect.annotateCurrentSpan("intent.id", intentId)
    const row = yield* intents.find(intentId)
    if (row === undefined || isEnded(row.status)) return done
    yield* Effect.annotateCurrentSpan(spanAttributesOf(row))
    if (row.ask || row.executor === "owner") return yield* ask(row)

    const address = (yield* accounts.me(row.userId as UserId)).account.address as Hex

    // A sent operation is only ever followed, never sent again: by its hash, whatever its agent's session is now.
    if (row.userOpHash !== null) return yield* finish(yield* operationOf(row), address)
    const { agent, canTrade, session } = yield* agentStore.tradingState(row.agentId!)

    // A plan's earlier operations go first; each leg still to decide goes with the others of its wave.
    const batch = row.batchId === null ? [row] : yield* intents.batch(row.userId, row.batchId)
    const waves = Array.dedupe(batch.map((other) => other.wave ?? 0)).filter((wave) => wave <= (row.wave ?? 0))
    let result: StepResult = done
    for (const wave of waves) {
      const pending = batch.filter((other) =>
        (other.wave ?? 0) === wave && other.userOpHash === null && !other.ask && PENDING.includes(other.status)
      )
      if (pending.length === 0) continue

      if (!canTrade) {
        for (const other of pending) yield* intents.advance(other, { _tag: "Cancelled" }).pipe(Effect.ignore)
        continue
      }
      result = yield* run(pending, { agentId: agent!.id, address, session: session! })
      if (result._tag === "WaitUntil" && wave < (row.wave ?? 0)) return result
    }
    return result
  })

  return AccountDesk.of({
    Send: ({ payload }) =>
      trades.confirm(
        { id: payload.userId as UserId, account: payload.account as Address },
        payload.signingRequestId as SigningRequestId,
        payload.credential
      ),
    Step: ({ payload }) =>
      step(payload.intentId).pipe(
        // A step that failed (the database, a bug) is tried again in a minute, not straight away.
        Effect.catch((error) =>
          Effect.logWarning(`Intent ${payload.intentId} step failed`, error).pipe(
            Effect.andThen(DateTime.now),
            Effect.map((now) => StepResult.cases.WaitUntil.make({ until: DateTime.add(now, { minutes: 1 }) }))
          )
        )
      )
  })
}))

/**
 * An agent intent from start to end: each step runs on its lane's desk; while it waits (prices, gas, the end of
 * a day), the workflow sleeps durably and steps again. One execution per intent, however often it is started.
 */
export const ExecuteIntent = Workflow.make("ExecuteIntent", {
  payload: { intentId: Schema.String, userId: Schema.String, desk: Schema.String },
  idempotencyKey: ({ intentId }) => intentId
}).annotate(...inGroup("trading"))

export const ExecuteIntentLive = ExecuteIntent.toLayer(Effect.fnUntraced(function*({ desk: deskId, intentId }) {
  const desk = yield* AccountDesk.client
  for (let attempt = 0;; attempt++) {
    const result = yield* Activity.make({
      name: `step-${attempt}`,
      success: StepResult,
      execute: desk(deskId).Step({ intentId }).pipe(Effect.orDie)
    })
    if (result._tag === "Done") return

    const wait = DateTime.distance(yield* DateTime.now, result.until)
    yield* DurableClock.sleep({ name: `wait-${attempt}`, duration: wait })
  }
}, measuredWorkflow("ExecuteIntent")))

export const DeskLive = Layer.mergeAll(AccountDeskLive, ExecuteIntentLive)
