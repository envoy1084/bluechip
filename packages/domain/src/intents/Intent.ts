/**
 * An intent: one trade someone wants to make, on its way through bluechip's one pipeline. You, an agent's automation,
 * the assistant, a chat platform or an MCP client create one; it is decided by the agent's onchain policies (or by
 * your Face ID), executed once, and recorded with why.
 *
 * @since 0.0.0
 */
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { AgentId, IntentId, SigningRequestId, TradeId } from "../Ids.ts"
import { Quote, StockSymbol } from "../market/Market.ts"
import { Shares, Usdc } from "../market/Units.ts"
import { EntitlementKey } from "../plans/Entitlements.ts"
import { PolicyId } from "../policies/AgentSpec.ts"
import { Route } from "../trading/Route.ts"
import { TradeWarning } from "../trading/Trade.ts"
import { CeremonyOptions } from "../WebAuthn.ts"

/**
 * Who asked for it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const IntentSource = Schema.Literals(["owner", "assistant", "automation", "channel", "mcp"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type IntentSource = typeof IntentSource.Type

/**
 * Who signs it: the agent's session key, inside its policies, or your passkey.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Executor = Schema.Literals(["agent", "owner"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Executor = typeof Executor.Type

/**
 * The trade: a stock, buy or sell, and how much (USDC to spend on a buy, shares to sell); or a switch of shares of one
 * stock for another (`to`), through USDC in one operation. One intent is one trade; an action over several stocks
 * makes several intents.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Leg = Schema.Union([
  Schema.Struct({
    symbol: StockSymbol,
    side: Schema.Literals(["buy", "sell"]),
    amount: Schema.Union([Schema.Struct({ usdc: Usdc }), Schema.Struct({ shares: Shares })])
  }),
  Schema.Struct({
    symbol: StockSymbol,
    side: Schema.Literal("switch"),
    to: StockSymbol,
    amount: Schema.Struct({ shares: Shares })
  })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Leg = typeof Leg.Type

/**
 * Why an intent waits instead of going ahead: prices paused (and the agent doesn't trade on them) or too old, no ETH
 * for gas, gas costing more right now than the agent's daily gas budget allows (`gasPrice`) or that budget spent for
 * today (`gasSpent`), the last minute of a UTC day (bundlers refuse an operation whose daily limits roll over), Base
 * not answering, the cash (`cash`) or shares (`shares`) it needs promised to another of the account's trades in flight, or the
 * month's sponsored gas spent with the gas setting `sponsoredOnly` (`sponsoredGas`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const WaitReason = Schema.Literals([
  "pricesPaused",
  "pricesStale",
  "noGas",
  "gasPrice",
  "gasSpent",
  "dayEnding",
  "unavailable",
  "cash",
  "shares",
  "sponsoredGas"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type WaitReason = typeof WaitReason.Type

/**
 * Why a trade waits for your approval whatever its agent's rules allow: it's your own (`owner`), its automation asks
 * first (`automation`), or the assistant's turn read text from outside bluechip (a web search, an agent's journal) that
 * could have asked for it (`outsideText`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const AskReason = Schema.Literals(["owner", "automation", "outsideText"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type AskReason = typeof AskReason.Type

/**
 * What the pipeline decided: the agent may send it (with the gas the simulation needs), it is bigger than the agent's
 * largest trade (your Face ID), it asks you first (`AskReason`: your Face ID), a policy refused it, it has to wait, your plan's limit for it is reached (`Limited`), or bluechip has
 * switched trading off (`Switched`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Decision = Schema.TaggedUnion({
  Passes: { callGasLimit: Schema.BigInt },
  OverLargestTrade: { maxPerTrade: Usdc },
  // Decisions stored before reasons were kept read as an automation's.
  Ask: { because: AskReason.pipe(Schema.withDecodingDefaultTypeKey(Effect.succeed("automation" as const))) },
  Refused: {
    policy: PolicyId,
    error: Schema.NullOr(Schema.String),
    stock: Schema.NullOr(Schema.String),
    message: Schema.String
  },
  Wait: { reason: WaitReason, until: Schema.DateTimeUtc },
  Limited: { key: EntitlementKey, limit: Schema.Number, resetsAt: Schema.NullOr(Schema.DateTimeUtc) },
  Switched: { reason: Schema.String }
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Decision = typeof Decision.Type

/**
 * Where an intent is. `proposed` → `deciding` → `sending` → `confirming` → `filled` or `failed`; or `needsApproval`
 * (then `awaitingSignature` once you approve), `blocked` by a policy, `waiting` to be decided again; your own trades
 * start at `awaitingSignature`. `declined`, `expired` and `cancelled` end it without sending.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const IntentStatus = Schema.Literals([
  "proposed",
  "deciding",
  "waiting",
  "needsApproval",
  "awaitingSignature",
  "sending",
  "confirming",
  "filled",
  "failed",
  "blocked",
  "declined",
  "expired",
  "cancelled"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type IntentStatus = typeof IntentStatus.Type

/**
 * What happens to an intent.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type IntentEvent =
  | { readonly _tag: "Decide" }
  | { readonly _tag: "Decided"; readonly decision: Decision }
  | { readonly _tag: "Prepared" }
  | { readonly _tag: "Signed" }
  | { readonly _tag: "Accepted" }
  | { readonly _tag: "Filled" }
  | { readonly _tag: "Failed" }
  | { readonly _tag: "Dropped" }
  | { readonly _tag: "Declined" }
  | { readonly _tag: "Expired" }
  | { readonly _tag: "Cancelled" }

/**
 * Whether nothing will happen to it any more.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.0
 */
export const isEnded = (status: IntentStatus): boolean =>
  (["filled", "failed", "blocked", "declined", "expired", "cancelled"] as ReadonlyArray<IntentStatus>).includes(status)

const step = (status: IntentStatus, from: ReadonlyArray<IntentStatus>, to: IntentStatus, what: string) =>
  from.includes(status) ? Result.succeed(to) : Result.fail(`a ${status} intent can't ${what}`)

/**
 * The next status after `event`, or why it can't happen.
 *
 * **Example** (An agent's trade within its policies)
 *
 * ```ts import.meta.vitest
 * import { transition } from "@bluechip/domain/intents/Intent"
 * import * as Result from "effect/Result"
 *
 * Result.getOrThrow(transition("proposed", { _tag: "Decide" })) // => "deciding"
 * Result.getOrThrow(transition("deciding", { _tag: "Decided", decision: { _tag: "Passes", callGasLimit: 1n } })) // => "sending"
 * ```
 *
 * @stability unstable
 * @category transitions
 * @since 0.0.0
 */
export const transition = (status: IntentStatus, event: IntentEvent): Result.Result<IntentStatus, string> => {
  switch (event._tag) {
    case "Decide":
      return step(status, ["proposed", "waiting"], "deciding", "be decided")
    case "Decided": {
      const decided: Readonly<Record<Decision["_tag"], IntentStatus>> = {
        Passes: "sending",
        OverLargestTrade: "needsApproval",
        Ask: "needsApproval",
        Refused: "blocked",
        Wait: "waiting",
        Limited: "blocked",
        Switched: "blocked"
      }
      return step(status, ["deciding"], decided[event.decision._tag], "take a decision")
    }
    case "Prepared":
      return step(status, ["proposed", "needsApproval"], "awaitingSignature", "wait for a signature")
    case "Signed":
      return step(status, ["awaitingSignature"], "sending", "be signed")
    case "Accepted":
      return step(status, ["sending"], "confirming", "be accepted")
    case "Filled":
      return step(status, ["confirming"], "filled", "fill")
    case "Failed":
      return step(status, ["sending", "confirming"], "failed", "fail")
    // Never included: proposed again, to be decided and sent with fresh fees.
    case "Dropped":
      return step(status, ["sending", "confirming"], "proposed", "be sent again")
    case "Declined":
      return step(status, ["needsApproval", "awaitingSignature"], "declined", "be declined")
    case "Expired":
      return step(status, ["waiting", "needsApproval", "awaitingSignature"], "expired", "expire")
    case "Cancelled":
      return step(status, ["proposed", "waiting", "needsApproval", "awaitingSignature"], "cancelled", "be cancelled")
  }
}

/**
 * An intent as the user sees it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Intent extends Schema.Class<Intent>("@bluechip/domain/intents/Intent/Intent")({
  id: IntentId,
  /** The agent it trades through; `null` for your own trades. */
  agentId: Schema.NullOr(AgentId),
  source: IntentSource,
  executor: Executor,
  /**
   * The agent's nonce lane: its own sequence at the EntryPoint, so the account's agents trade in parallel. `null` for
   * your own trades, which use your passkey's.
   */
  lane: Schema.NullOr(Schema.Int),
  leg: Leg,
  /** Why, in words. */
  reason: Schema.String,
  status: IntentStatus,
  decision: Schema.NullOr(Decision),
  /**
   * The plan it belongs to, when it's one of several trades planned together, and which operation of that plan it
   * goes out in (`wave`): the legs of a wave are sent in one operation. `null` for a trade on its own.
   */
  batch: Schema.NullOr(Schema.Struct({ id: Schema.String, wave: Schema.Int })),
  /** The route it was sent with, once planned; its candidates are `GET /intents/:id/route`. */
  route: Schema.NullOr(Route),
  tradeId: Schema.NullOr(TradeId),
  expiresAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc,
  updatedAt: Schema.DateTimeUtc
}) {}

/**
 * An intent prepared for your passkey: your own trade, or an agent's trade you approved. The WebAuthn request (its
 * challenge is the user operation's hash), the quote, anything to look at twice, and the other trades of its plan
 * waiting for you that the same signature sends with it, in one operation (`together`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class IntentRequest extends Schema.Class<IntentRequest>("@bluechip/domain/intents/Intent/IntentRequest")({
  id: SigningRequestId,
  options: CeremonyOptions,
  intent: Intent,
  quote: Quote,
  warnings: Schema.Array(TradeWarning),
  together: Schema.Array(Schema.Struct({ intent: Intent, quote: Quote })),
  /** bluechip's fee on the operation at its rate: a plan's one fee, on its larger side (`null` with none). */
  fee: Schema.NullOr(Schema.Struct({ bps: Schema.Int, usdc: Usdc })),
  /** Whether this also deploys the account (its first transaction). */
  deploysAccount: Schema.Boolean,
  expiresAt: Schema.DateTimeUtc
}) {}
