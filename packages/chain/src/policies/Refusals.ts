/**
 * Why the chain refused an agent's operation, from its revert data, said as the policy that refused it: in validation
 * by `TradeGuard` or one of Namera's limits (the bundler drops it, nothing is paid), or in execution by `TradeGuard`
 * (its own checks of what moved, of approvals and of prices) or one of its `StandardRules` (whose errors come back as
 * the rules raise them). Validation returns a bare failure, without the check that failed; execution's errors name
 * theirs.
 *
 * @since 0.0.0
 */
import type { PolicyId } from "@bluechip/domain/policies/AgentSpec"
import * as GasPolicy from "@namera-ai/contracts/GasPolicy"
import * as RateLimitPolicy from "@namera-ai/contracts/RateLimitPolicy"
import { type Abi, type Address, decodeErrorResult, type Hex, isAddressEqual, parseAbi, zeroAddress } from "viem"
import type { Deployment, SessionContracts } from "../Deployment.ts"
import { agentConfigsAbi, pricingAbi, standardRulesAbi, tradeGuardAbi } from "./Deployed.ts"
import { RULES } from "./Rules.ts"

/**
 * An operation a policy refused: the policy, the contract's error (`null` when validation doesn't say which check
 * failed), the stock it is about, and a sentence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Refusal {
  readonly policy: PolicyId
  readonly error: string | null
  readonly stock: string | null
  readonly message: string
}

/**
 * The guard's own checks, by error: the cash an operation spends belongs to its most at once, everything else (what
 * moved, approvals, prices and its catalog) to the agent's trade policy. A route whose sums don't add up is stopped
 * whole, and nothing moves.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GUARD_CHECKS: Readonly<
  Record<string, { readonly policy: PolicyId; readonly message: (stock: string) => string }>
> = {
  OverMaxCash: { policy: "tradeSize", message: () => "More at once than it trades on its own." },
  OverDailyCash: { policy: "trade", message: () => "More than it may spend today." },
  NotTradable: { policy: "trade", message: (stock) => `It may not trade ${stock}.` },
  WrongDirection: { policy: "trade", message: (stock) => `It may not trade ${stock} that way.` },
  UnpricedMove: {
    policy: "trade",
    message: (stock) => `${stock} has no price, so it trades only against cash, on its own.`
  },
  NoCashSide: { policy: "trade", message: () => "The route didn't add up, so the trade was stopped. Nothing moved." },
  CashWithoutAsset: {
    policy: "trade",
    message: () => "The route didn't add up, so the trade was stopped. Nothing moved."
  },
  AllowanceLeft: {
    policy: "trade",
    message: () => "The route didn't add up, so the trade was stopped. Nothing moved."
  },
  UnreadableLeg: {
    policy: "trade",
    message: () => "The route didn't add up, so the trade was stopped. Nothing moved."
  },
  OverFee: {
    policy: "trade",
    message: () => "The fee was more than the most it may be, so the trade was stopped. Nothing moved."
  },
  ReadFailed: { policy: "trade", message: () => "A token or price feed couldn't be read." },
  SequencerDown: {
    policy: "trade",
    message: () => "Base's sequencer was down recently, so prices can't be trusted yet."
  },
  PricesStale: { policy: "trade", message: (stock) => `Chainlink's price for ${stock} is too old.` },
  PriceUnavailable: { policy: "trade", message: (stock) => `There's no price for ${stock} right now.` },
  PausedTradingOff: { policy: "trade", message: () => "Markets are closed, and it waits for them to open." },
  PolicyNotInitialized: { policy: "trade", message: () => "This agent's session isn't set up for the guard." },
  CatalogNotPublished: { policy: "trade", message: () => "This agent's catalog isn't published." }
}

const sessionErrors = parseAbi([
  "error PolicyViolation(bytes32 permissionId, address policy)",
  "error ExecutionPolicyViolation(bytes32 permissionId, address policy, bytes reason)"
]) as Abi

const decode = (abi: Abi, data: Hex) => {
  try {
    return decodeErrorResult({ abi, data })
  } catch {
    return undefined
  }
}

const stockNamed = (deployment: Deployment, value: unknown) =>
  deployment.stocks.find((stock) => typeof value === "string" && isAddressEqual(stock.token, value as Address))
    ?.symbol ?? null

/**
 * Why a policy of a session on `contracts` refused an operation, from revert data; `undefined` when something else
 * reverted. The guard is the session's own, which may be an earlier version than the deployment's current one.
 *
 * @stability unstable
 * @category refusals
 * @since 0.0.0
 */
export const refusalOf = (deployment: Deployment, contracts: SessionContracts, data: Hex): Refusal | undefined => {
  // Smart Sessions refusing a session's policy, and SessionHook wrapping an execution policy's revert.
  const session = decode(sessionErrors, data)
  if (session === undefined) return undefined

  const [, policy, reason] = session.args as unknown as readonly [Hex, Address, Hex | undefined]
  if (session.errorName === "PolicyViolation") {
    const validation: ReadonlyArray<
      { readonly address: Address; readonly policy: PolicyId; readonly message: string }
    > = [
      {
        address: contracts.tradeGuard,
        policy: "trade",
        message:
          "Not a trade it may make: another stock or venue, the other direction, or over its most at once or a day."
      },
      { address: RateLimitPolicy.addressV1, policy: "tradesPerDay", message: "It has made all of today's trades." },
      { address: GasPolicy.addressV1, policy: "gasBudget", message: "It has used today's gas." }
    ]
    const refused = validation.find((candidate) => isAddressEqual(candidate.address, policy))
    return refused === undefined
      ? undefined
      : { policy: refused.policy, error: null, stock: null, message: refused.message }
  }
  if (!isAddressEqual(policy, contracts.tradeGuard) || reason === undefined) return undefined

  // The guard bubbles up its modules' reverts, and its rule sets'.
  const found = decode([...tradeGuardAbi, ...pricingAbi, ...agentConfigsAbi, ...standardRulesAbi] as Abi, reason)
  if (found === undefined) return undefined
  const asset = found.args?.[0]
  const stock = stockNamed(deployment, asset)

  const check = GUARD_CHECKS[found.errorName]
  if (check !== undefined) {
    return { policy: check.policy, error: found.errorName, stock, message: check.message(stock ?? "a stock") }
  }

  // A rule's error comes back as `StandardRules` raised it.
  for (const rule of RULES) {
    const message = rule.errors[found.errorName]
    if (message === undefined) continue
    // The rebalance rule names cash as the zero address.
    const cash = typeof asset === "string" && isAddressEqual(asset as Address, zeroAddress)
    return {
      policy: rule.policy,
      error: found.errorName,
      stock,
      message: message(stock ?? (cash ? "your cash" : "a stock"))
    }
  }
  return undefined
}

// `PolicyViolation` and `ExecutionPolicyViolation`'s selectors, with their arguments.
const SESSION_REFUSAL = /0x(?:3b577361|ee276506)[0-9a-fA-F]*/

/**
 * Why a policy refused an operation, from what the bundler or a receipt said: the first session refusal found in an
 * error's revert data, its messages, and its reasons' and causes'. A bundler may say only "execution reverted" and put
 * the revert in the error's `data` (Alchemy's does), so the data is read as well as the words.
 *
 * @stability unstable
 * @category refusals
 * @since 0.0.0
 */
export const refusalFrom = (
  deployment: Deployment,
  contracts: SessionContracts,
  failure: unknown
): Refusal | undefined => {
  const seen = new Set<unknown>()
  const visit = (at: unknown): Refusal | undefined => {
    if (at === undefined || at === null || seen.has(at)) return undefined
    seen.add(at)

    const fields = at as {
      readonly data?: unknown
      readonly message?: unknown
      readonly reason?: unknown
      readonly cause?: unknown
    }
    const texts = typeof at === "string"
      ? [at]
      : [fields.data, fields.message].filter((text) => typeof text === "string")
    for (const text of texts) {
      const found = SESSION_REFUSAL.exec(text as string)?.[0]
      if (found !== undefined) return refusalOf(deployment, contracts, found as Hex)
    }
    return typeof at === "string" ? undefined : visit(fields.reason) ?? visit(fields.cause)
  }
  return visit(failure)
}
