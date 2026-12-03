import {
  Conflict,
  type InsufficientCash,
  type InsufficientShares,
  type LimitReached,
  NotFound,
  type NotTradable,
  type Paused,
  type PriceCheckFailed,
  type QuoteUnavailable,
  type SignatureRejected,
  Unavailable
} from "@bluechip/domain/Errors"
import type { AgentId, IntentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { waves } from "@bluechip/domain/intents/Batch"
import { type Decision, type Intent, IntentRequest, type Leg } from "@bluechip/domain/intents/Intent"
import type { Usdc } from "@bluechip/domain/market/Units"
import { complete } from "@bluechip/domain/policies/Catalog"
import { configOf } from "@bluechip/domain/policies/Policy"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import type { Hex } from "viem"
import { AgentStore } from "../agents/AgentStore.ts"
import { GasPolicy } from "../gas/GasPolicy.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { type TradeLink, Trades } from "../trading/Trades.ts"
import { AgentExecutor } from "./AgentExecutor.ts"
import { AccountDesk, deskOf, ExecuteIntent } from "./Desk.ts"
import { type IntentInput, type IntentRow, IntentStore, toIntent } from "./IntentStore.ts"

/**
 * Trades asked for together: yours (`agentId` null) or one of your agents', one per stock. `ask` makes an agent's
 * trades wait for your approval even within its rules (the assistant's, after it read outside text).
 */
export type PlanInput = Omit<IntentInput, "leg" | "batch" | "dedupeKey"> & {
  readonly legs: ReadonlyArray<Leg>
}

type TradeError =
  | LimitReached
  | InsufficientCash
  | InsufficientShares
  | NotTradable
  | QuoteUnavailable
  | PriceCheckFailed
  | NotFound
  | Conflict
  | Paused
  | Unavailable

/**
 * Every trade goes through here. An agent's trade becomes an intent its desk decides against the agent's onchain
 * policies in the background; your own trade, or an agent's trade you approve, is prepared for your passkey and
 * carried out by the owner executor (`Trades`).
 */
export class Intents extends Context.Service<Intents, {
  readonly preview: (
    owner: Owner,
    agentId: AgentId,
    leg: Leg
  ) => Effect.Effect<Decision, NotFound | Conflict | Unavailable>
  readonly create: (owner: Owner, input: IntentInput) => Effect.Effect<Intent | IntentRequest, TradeError>
  /**
   * Several trades asked for together, one batch: yours are prepared together for one passkey signature (one
   * operation, sells first); an agent's go to its desk in waves, each within what it may spend at once, every one
   * decided by its policies.
   */
  readonly createPlan: (
    owner: Owner,
    input: PlanInput
  ) => Effect.Effect<IntentRequest | ReadonlyArray<Intent>, TradeError>
  /**
   * An intent an automation proposes: an agent's trade its desk decides (asking you first when `ask`), or your own
   * trade, which always waits for your approval. Created once per dedupe key; nothing is checked before the desk.
   */
  readonly propose: (owner: Owner, input: IntentInput) => Effect.Effect<Intent>
  readonly list: IntentStore["Service"]["list"]
  readonly find: (owner: Owner, id: IntentId) => Effect.Effect<Intent, NotFound>
  readonly approvals: (owner: Owner) => Effect.Effect<ReadonlyArray<Intent>>
  readonly approve: (owner: Owner, id: IntentId, requestId: string) => Effect.Effect<IntentRequest, TradeError>
  /**
   * bluechip's fee on approving intent `id` now, with the other trades of its plan approving it sends: what its
   * request would say once prepared, before anything is (`null` at no rate).
   */
  readonly approvalFee: (
    owner: Owner,
    id: IntentId
  ) => Effect.Effect<
    { readonly bps: number; readonly usdc: Usdc } | null,
    NotFound | NotTradable | QuoteUnavailable | Paused | Unavailable
  >
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Intent, NotFound | Conflict | SignatureRejected | Unavailable>
  readonly decline: (owner: Owner, id: IntentId) => Effect.Effect<Intent, NotFound | Conflict>
  readonly cancel: (owner: Owner, id: IntentId) => Effect.Effect<Intent, NotFound | Conflict>
}>()("@bluechip/server/Intents") {
  static readonly layer = Layer.effect(
    Intents,
    Effect.gen(function*() {
      const agentStore = yield* AgentStore
      const store = yield* IntentStore
      const entitlements = yield* Entitlements
      const trades = yield* Trades
      const executor = yield* AgentExecutor
      const engine = yield* WorkflowEngine.WorkflowEngine
      const desk = yield* AccountDesk.client
      const gas = yield* GasPolicy

      // Started every time, not only when the intent is new: the workflow is keyed by the intent, so a second start
      // does nothing, and an intent whose first start was cut off still runs.
      const execute = (row: IntentRow) =>
        ExecuteIntent.execute({ intentId: row.id, userId: row.userId as UserId, desk: deskOf(row) }, {
          discard: true
        }).pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))

      // The agent, and its session in force, while it can trade.
      const tradingAgent = Effect.fnUntraced(function*(owner: Owner, agentId: AgentId) {
        yield* agentStore.owned(owner, agentId)
        const { agent, canTrade, session } = yield* agentStore.tradingState(agentId)
        if (!canTrade) return yield* new Conflict({ reason: "agentBusy" })
        return { agent: agent!, session: session! }
      })

      // Prepares an intent for your passkey (your own trade, or an agent's you approve) with the other trades of its
      // plan waiting for you, one per stock: one signature sends them all. An approval keeps its own deadline: the
      // signing window only bounds a trade that has none (yours), so a Face ID you cancel never shortens it.
      const waitingWith = Effect.fnUntraced(function*(row: IntentRow) {
        const waiting = row.batchId === null ?
          [] :
          (yield* store.batch(row.userId, row.batchId)).filter((other) =>
            other.id !== row.id && other.agentId === row.agentId &&
            (other.status === "needsApproval" || other.status === "awaitingSignature")
          )
        const rows = [row]
        for (const other of waiting) {
          if (!rows.some((taken) => taken.leg.symbol === other.leg.symbol)) rows.push(other)
        }
        return rows
      })

      const prepareForOwner = Effect.fnUntraced(function*(
        owner: Owner,
        rows: ReadonlyArray<IntentRow>,
        requestId: string,
        source: TradeLink["source"]
      ) {
        const { quotes, request } = yield* trades.prepare(
          owner,
          requestId,
          rows.map((leg) => ({ leg: leg.leg, link: { intentId: leg.id, agentId: leg.agentId, source } }))
        )
        const prepared: Array<IntentRow> = []
        for (const leg of rows) {
          prepared.push(
            leg.status === "awaitingSignature" ? leg : yield* store.advance(leg, { _tag: "Prepared" }, {
              signingRequestId: request.id as `signing_${string}`,
              executor: "owner",
              expiresAt: leg.expiresAt ?? request.expiresAt
            })
          )
        }
        // The request lists its legs sells first: each intent's own quote.
        const quoteOf = (leg: IntentRow) => quotes.find((quote) => quote.symbol === leg.leg.symbol)!
        return new IntentRequest({
          id: request.id,
          options: request.options,
          intent: toIntent(prepared[0]!),
          quote: quoteOf(prepared[0]!),
          warnings: request.warnings,
          together: prepared.slice(1).map((leg) => ({ intent: toIntent(leg), quote: quoteOf(leg) })),
          fee: request.fee,
          deploysAccount: request.deploysAccount,
          expiresAt: request.expiresAt
        })
      })

      const preview = Effect.fn("Intents.preview")(function*(owner: Owner, agentId: AgentId, leg: Leg) {
        const { agent, session } = yield* tradingAgent(owner, agentId)
        const decided = yield* executor.decide({
          agentId: agent.id,
          account: owner.account as Hex,
          session,
          legs: [leg],
          mayPayUsdc: yield* gas.mayPayUsdc(owner.id),
          feeBps: yield* entitlements.feeBps(owner.id)
        })
          .pipe(
            Effect.catchTag(
              "ChainError",
              () => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))
            )
          )
        return decided.decision
      })

      const create = Effect.fn("Intents.create")(function*(owner: Owner, input: IntentInput) {
        if (input.agentId === null) {
          // A trade that can't be prepared (no cash, no quote, an unfair price) leaves no intent behind.
          const { row } = yield* store.insert(owner, input)
          return yield* prepareForOwner(owner, [row], input.requestId, "owner").pipe(
            Effect.tapError(() => row.status === "proposed" ? store.remove(row.id) : Effect.void)
          )
        }

        yield* tradingAgent(owner, input.agentId)
        // Counted once per intent, however often its request is replayed.
        yield* entitlements.consume(owner.id, "intents.agent", 1, {
          fact: input.dedupeKey ?? `request:${input.requestId}`
        })
        const { row } = yield* store.insert(owner, input)
        yield* execute(row)
        return toIntent(row)
      })

      const createPlan = Effect.fn("Intents.createPlan")(function*(owner: Owner, input: PlanInput) {
        const { legs, ...rest } = input
        if (legs.length === 1) {
          const one = yield* create(owner, { ...rest, leg: legs[0]! })
          return one instanceof IntentRequest ? one : [one]
        }

        if (input.agentId === null) {
          // Prepared together or not at all: a plan that can't be prepared (no cash, no quote) leaves no intent behind.
          const rows: Array<IntentRow> = []
          for (const [index, leg] of legs.entries()) {
            rows.push(
              (yield* store.insert(owner, {
                ...rest,
                requestId: `${input.requestId}:${index}`,
                leg,
                batch: { id: input.requestId, wave: 0 }
              })).row
            )
          }
          return yield* prepareForOwner(owner, rows, input.requestId, "owner").pipe(
            Effect.tapError(() =>
              Effect.forEach(rows, (row) => row.status === "proposed" ? store.remove(row.id) : Effect.void, {
                discard: true
              })
            )
          )
        }

        const { session } = yield* tradingAgent(owner, input.agentId)
        const spec = complete(session.spec)
        const operations = waves(legs, { maxBuyCash: configOf(spec.policies, tradeSize)?.maxPerTrade })
        const created: Array<Intent> = []
        for (const [wave, operation] of operations.entries()) {
          for (const leg of operation) {
            const index = created.length
            const intent = yield* create(owner, {
              ...rest,
              requestId: `${input.requestId}:${index}`,
              leg,
              batch: { id: input.requestId, wave }
            })
            created.push(intent as Intent)
          }
        }
        return created
      })

      const propose = Effect.fn("Intents.propose")(function*(owner: Owner, input: IntentInput) {
        const { row } = yield* store.insert(owner, input)

        // An agent's intent counts against the day's ceiling, once per intent (its fact is its dedupe key); past it the
        // intent stays, decided `Limited`, so the run says why nothing traded. A protective sale never counts.
        if (input.agentId !== null && row.status === "proposed" && input.protective !== true) {
          const counted = yield* entitlements.consume(owner.id, "intents.agent", 1, {
            fact: input.dedupeKey ?? `request:${input.requestId}`
          }).pipe(Effect.result)
          if (counted._tag === "Failure") {
            const { key, limit, resetsAt } = counted.failure
            const deciding = yield* store.advance(row, { _tag: "Decide" }).pipe(Effect.orDie)
            const limited = yield* store.advance(deciding, {
              _tag: "Decided",
              decision: { _tag: "Limited", key, limit, resetsAt }
            }).pipe(Effect.orDie)
            return toIntent(limited)
          }
        }

        yield* execute(row)
        return toIntent(row)
      })

      const find = Effect.fn("Intents.find")(function*(owner: Owner, id: IntentId) {
        return toIntent(yield* store.owned(owner, id))
      })

      const approve = Effect.fn("Intents.approve")(function*(owner: Owner, id: IntentId, requestId: string) {
        const row = yield* store.owned(owner, id)
        if (row.status !== "needsApproval" && row.status !== "awaitingSignature") {
          return yield* new Conflict({ reason: "intentClosed" })
        }
        // Your own trade an automation proposed has no agent to check.
        if (row.agentId !== null) yield* tradingAgent(owner, row.agentId as AgentId)
        return yield* prepareForOwner(owner, yield* waitingWith(row), requestId, "approval")
      })

      const approvalFee = Effect.fn("Intents.approvalFee")(function*(owner: Owner, id: IntentId) {
        const row = yield* store.owned(owner, id)
        return yield* trades.feeOf(owner, (yield* waitingWith(row)).map((leg) => leg.leg))
      })

      const confirm = Effect.fn("Intents.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        // Sent on the account's desk, after any of its agents' trades already on their way.
        const trade = yield* desk(deskOf({ userId: owner.id, lane: null })).Send({
          userId: owner.id,
          account: owner.account,
          signingRequestId: id,
          credential
        }).pipe(
          Effect.catchTag(
            ["EntityNotAssignedToRunner", "PersistenceError", "MailboxFull", "AlreadyProcessingMessage"],
            (error) =>
              Effect.logWarning("The account's desk didn't take a send", error).pipe(
                Effect.andThen(Effect.fail(new Unavailable({ dependency: "database", retryAfterSeconds: 5 })))
              )
          )
        )
        const row = yield* store.byTrade(trade.id)
        if (row === undefined) return yield* new NotFound({ resource: "intent", id })
        return toIntent(row)
      })

      const end = (event: "Declined" | "Cancelled") =>
        Effect.fnUntraced(function*(owner: Owner, id: IntentId) {
          const row = yield* store.owned(owner, id)
          return toIntent(yield* store.advance(row, { _tag: event }))
        })

      return Intents.of({
        createPlan,
        preview,
        create,
        propose,
        list: store.list,
        find,
        approvals: store.approvals,
        approve,
        approvalFee,
        confirm,
        decline: Effect.fn("Intents.decline")(end("Declined")),
        cancel: Effect.fn("Intents.cancel")(end("Cancelled"))
      })
    })
  )
}
