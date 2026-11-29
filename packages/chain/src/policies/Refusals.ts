/**
 * Why the chain refused an agent's operation, from its revert data, said as the policy that refused it: in validation
 * by `TradePolicy` or one of Namera's limits (the bundler drops it, nothing is paid), or in execution by `TradeGuard`
 * (its own checks of what moved, of approvals and of prices, or one of the rules compiled into it). `TradePolicy`
 * returns a bare failure, without the check that failed; the guard's errors name theirs.
 *
 * @since 0.0.0
 */
import type { PolicyId } from "@bluechip/domain/policies/AgentSpec"
import * as GasPolicy from "@namera-ai/contracts/GasPolicy"
import * as RateLimitPolicy from "@namera-ai/contracts/RateLimitPolicy"
import { type Abi, type Address, decodeErrorResult, type Hex, isAddressEqual, parseAbi, zeroAddress } from "viem"
import type { Deployment } from "../Deployment.ts"
import { tradeGuardAbi } from "./Deployed.ts"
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
 * The guard's own checks, by error: what moved and approvals belong to the trade policy, prices to the fair-price
 * policy.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GUARD_CHECKS: Readonly<
  Record<string, { readonly policy: PolicyId; readonly message: (stock: string) => string }>
> = {
  SequencerDown: {
    policy: "fairPrice",
    message: () => "Base's sequencer was down recently, so prices can't be trusted yet."
  },
  NotAllowedStock: { policy: "trade", message: (stock) => `It may not trade ${stock}.` },
  WrongDirection: { policy: "trade", message: (stock) => `It may not trade ${stock} that way.` },
  NoCashSide: { policy: "trade", message: () => "A stock moved without cash moving the other way." },
  CashWithoutStock: { policy: "trade", message: () => "Money left the account without a stock arriving." },
  AllowanceLeft: { policy: "trade", message: () => "A route left part of an approval unspent." },
  ReadFailed: { policy: "trade", message: () => "A token or price feed couldn't be read." },
  PricesStale: { policy: "fairPrice", message: (stock) => `Chainlink's price for ${stock} is too old.` },
  PausedTradingOff: { policy: "fairPrice", message: () => "It doesn't trade while prices are paused." },
  PolicyNotInitialized: { policy: "trade", message: () => "This agent's session isn't set up for the guard." }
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
 * Why a policy of `deployment` refused an operation, from revert data; `undefined` when something else reverted.
 *
 * @stability unstable
 * @category refusals
 * @since 0.0.0
 */
export const refusalOf = (deployment: Deployment, data: Hex): Refusal | undefined => {
  // Smart Sessions refusing a session's policy, and SessionHook wrapping an execution policy's revert.
  const session = decode(sessionErrors, data)
  if (session === undefined) return undefined

  const [, policy, reason] = session.args as unknown as readonly [Hex, Address, Hex | undefined]
  if (session.errorName === "PolicyViolation") {
    const validation: ReadonlyArray<
      { readonly address: Address; readonly policy: PolicyId; readonly message: string }
    > = [
      {
        address: deployment.policies.tradePolicy,
        policy: "trade",
        message:
          "Not a trade it may make: another stock or venue, the other direction, or over its budget or largest trade."
      },
      { address: RateLimitPolicy.addressV1, policy: "tradesPerDay", message: "It has made all of today's trades." },
      { address: GasPolicy.addressV1, policy: "gasBudget", message: "It has used today's gas." }
    ]
    const refused = validation.find((candidate) => isAddressEqual(candidate.address, policy))
    return refused === undefined
      ? undefined
      : { policy: refused.policy, error: null, stock: null, message: refused.message }
  }
  if (!isAddressEqual(policy, deployment.policies.tradeGuard) || reason === undefined) return undefined

  const found = decode(tradeGuardAbi as Abi, reason)
  if (found === undefined) return undefined
  const asset = found.args?.[0]
  const stock = stockNamed(deployment, asset)

  const check = GUARD_CHECKS[found.errorName]
  if (check !== undefined) {
    return { policy: check.policy, error: found.errorName, stock, message: check.message(stock ?? "a stock") }
  }

  // The rules are compiled into the guard: its ABI carries their errors.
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

/**
 * Why a policy refused an operation, from what the bundler or a receipt said: the first session refusal found in an
 * error's messages (and its causes'), or in a receipt's revert reason.
 *
 * @stability unstable
 * @category refusals
 * @since 0.0.0
 */
export const refusalFrom = (deployment: Deployment, failure: unknown): Refusal | undefined => {
  for (let at: unknown = failure; at !== undefined && at !== null; at = (at as { cause?: unknown }).cause) {
    const text = typeof at === "string" ? at : String((at as { message?: unknown }).message ?? "")
    // `PolicyViolation` and `ExecutionPolicyViolation`'s selectors, with their arguments.
    const found = /0x(?:3b577361|ee276506)[0-9a-fA-F]*/.exec(text)?.[0]
    if (found !== undefined) return refusalOf(deployment, found as Hex)
    if (typeof at === "string") return undefined
  }
  return undefined
}
