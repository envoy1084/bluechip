/**
 * The trade pipeline's events: an intent from its creation to its settlement, the route it was sent with, and the cash
 * or shares it held while in flight.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Payer } from "../gas/Gas.ts"
import { AgentId, IntentId, SigningRequestId, TradeId } from "../Ids.ts"
import { Decision, IntentSource, Leg } from "../intents/Intent.ts"
import { Asset } from "../policies/Rebalance.ts"
import { Choice } from "../trading/Route.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const TradingEvents = {
  IntentCreated: { intentId: IntentId, agentId: Schema.NullOr(AgentId), source: IntentSource, leg: Leg },
  IntentDecided: { intentId: IntentId, decision: Decision },
  IntentRouted: { intentId: IntentId, choice: Choice, venues: Schema.Array(Schema.String), quotedOut: Schema.BigInt },
  IntentSent: { intentId: IntentId, lane: Schema.NullOr(Schema.Int), userOpHash: Schema.String, payer: Payer },
  IntentSettled: {
    intentId: IntentId,
    tradeId: TradeId,
    amountIn: Schema.BigInt,
    amountOut: Schema.BigInt,
    gasUsd: Schema.Number
  },
  IntentFailed: { intentId: IntentId, reason: Schema.String },
  IntentEnded: { intentId: IntentId, how: Schema.Literals(["declined", "expired", "cancelled"]) },
  // Held by an agent's operation (its first intent) or by one you signed (its signing request).
  ReservationHeld: {
    intentId: Schema.optional(IntentId),
    signingRequestId: Schema.optional(SigningRequestId),
    asset: Asset,
    amount: Schema.BigInt
  },
  ReservationReleased: {
    intentId: Schema.optional(IntentId),
    signingRequestId: Schema.optional(SigningRequestId),
    asset: Asset,
    amount: Schema.BigInt
  }
}
