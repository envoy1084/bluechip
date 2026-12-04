/**
 * Propose tools: trades become intents, and the pipeline decides them. An agent within its policies sends its trade;
 * anything else waits for the user's Face ID or is blocked with the policy that refused it. The model never sends.
 *
 * @since 0.0.0
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import { Card, describeCard } from "../assistant/Card.ts"
import { StockSymbol } from "../market/Market.ts"
import { Caller, ToolProblem } from "./Caller.ts"
import { AgentIdParam } from "./Params.ts"
import { Risk } from "./Risk.ts"
import { say } from "./Words.ts"

/**
 * The longest reason a proposal carries.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_REASON_LENGTH = 200

// A plain string: a trimmed string's pattern held Anthropic's constrained decoding in a loop. Handlers trim it.
const Reason = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(MAX_REASON_LENGTH)).annotate({
  description: "Why, in a short sentence the user will read with the trade."
})

/**
 * The most trades one proposal carries: as many as a plan's operation sends, the one Face ID or wave they go out in.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_PROPOSED_TRADES = 8

/**
 * One trade of a proposal: a buy in dollars, a sale in shares (or every share held), or a switch of shares (or every
 * share held) of one stock into another, made from what the sale brings.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ProposedTrade = Schema.Struct({
  symbol: StockSymbol.annotate({ description: "The stock bought, sold, or switched out of." }),
  side: Schema.Literals(["buy", "sell", "switch"]),
  dollars: Schema.NullOr(Schema.Finite).annotate({ description: "Dollars to spend on a buy; null otherwise." }),
  shares: Schema.NullOr(Schema.Finite).annotate({
    description: "Shares to sell or switch; null for a buy, or with all."
  }),
  all: Schema.Boolean.annotate({ description: "Sell or switch every share held; false for a buy." }),
  to: Schema.NullOr(StockSymbol).annotate({ description: "The stock a switch buys; null otherwise." })
})

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ProposeTrades = Tool.make("proposeTrades", {
  description: "Proposes one or more trades as one plan, through an agent (its policies decide each: it sends it, " +
    "asks the user, or blocks it) or as the user (all prepared together, sent in one transaction after one Face ID, " +
    "sells first so their cash pays for the buys). A buy takes dollars; a sale shares, or all to sell every share " +
    "held; a switch sells shares (or all) of one stock and buys another with what the sale brings, in the same " +
    "transaction: use it to swap or move between stocks. Each stock once per plan. It reads balances and quotes " +
    "itself, so don't read the portfolio or quote first just to trade. Returns the outcome: being sent, waiting for " +
    "the user's approval, blocked by a named policy and why, or waiting; the user's trades come with their quotes. " +
    "Tell the user the plan, the outcome and what they need to do; never claim it happened unless the result says so.",
  parameters: Schema.Struct({
    agentId: Schema.NullOr(AgentIdParam).annotate({
      description: "The agent to trade through; null to trade as the user."
    }),
    trades: Schema.Array(ProposedTrade).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_PROPOSED_TRADES)),
    reason: Reason
  }),
  success: Schema.Array(Card),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (cards) => say(cards.map(describeCard))
}).annotate(Risk, "propose").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ProposeRebalance = Tool.make("proposeRebalance", {
  description: "Proposes the trades that bring the portfolio back to a rebalancer agent's target mix, one intent per " +
    "stock that drifted past its trigger, each decided by the agent's policies. Returns each trade with its outcome: " +
    "tell the user what moves and what waits for them.",
  parameters: Schema.Struct({ agentId: AgentIdParam, reason: Reason }),
  success: Schema.Array(Card),
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (cards) =>
    say(cards.length === 0 ? "Nothing has drifted past the trigger: no trades." : cards.map(describeCard))
}).annotate(Risk, "propose").annotate(Tool.Strict, true)

/**
 * @stability unstable
 * @category tools
 * @since 0.0.0
 */
export const ProposeWithdrawal = Tool.make("proposeWithdrawal", {
  description: "Prepares sending the user's cash (USDC on Base) to an ENS name (vitalik.eth, bob.bchip.eth, or a " +
    "bare bluechip handle such as bob) or an address, for the user to review and approve with Face ID in the app. " +
    "The name is resolved to the address it will be sent to: tell the user the name, the address and the amount, and " +
    "any warning. Nothing is sent from the chat; money leaves only after the user's Face ID.",
  parameters: Schema.Struct({
    to: Schema.String.annotate({ description: "An ENS name, a bluechip handle, or a 0x address." }),
    dollars: Schema.Finite.annotate({ description: "Dollars of USDC to send." })
  }),
  success: Card,
  failure: ToolProblem,
  failureMode: "return",
  dependencies: [Caller],
  toModelOutput: (card) => say(describeCard(card))
}).annotate(Risk, "sign").annotate(Tool.Strict, true)
