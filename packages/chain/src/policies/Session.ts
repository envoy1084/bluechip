/**
 * An agent's Namera session from its spec: the policies its key carries (compiled from the catalog), the owner's calls
 * that lock it, change it (swapping only the onchain policies that changed) or renew it with a new key, and the grant
 * the agent trades with.
 *
 * @since 0.0.0
 */
import type { AgentSpec, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import { gasBudget } from "@bluechip/domain/policies/GasBudget"
import { tradesPerDay } from "@bluechip/domain/policies/TradesPerDay"
import * as AllowPolicy from "@namera-ai/contracts/AllowPolicy"
import * as GasPolicy from "@namera-ai/contracts/GasPolicy"
import * as RateLimitPolicy from "@namera-ai/contracts/RateLimitPolicy"
import * as SmartSession from "@namera-ai/contracts/SmartSession"
import type * as SmartAccount from "@namera-ai/sdk/accounts/SmartAccount"
import * as Grant from "@namera-ai/sdk/Grant"
import * as SessionKey from "@namera-ai/sdk/keys/SessionKey"
import * as Policy from "@namera-ai/sdk/Policy"
import * as Session from "@namera-ai/sdk/Session"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, type Hex, keccak256, stringToHex } from "viem"
import { ChainClient } from "../ChainClient.ts"
import type { Deployment } from "../Deployment.ts"
import { agentInit, encodeAgentInit } from "./AgentConfig.ts"
import { required, RULES } from "./Rules.ts"

/**
 * The agent as its sessions name it onchain: what `TradeGuard` keys the day's cash by and `StandardRules` its ledgers
 * by, the same in every session of the agent (its lock, each change and each renewal), so a new key starts from what
 * the agent already spent. Another agent's differs, so each has its own budget.
 *
 * **Example** (An agent's key)
 *
 * ```ts import.meta.vitest
 * import { agentKey } from "@bluechip/chain/policies/Session"
 *
 * agentKey("agent_01") === agentKey("agent_01") // => true
 * agentKey("agent_01") === agentKey("agent_02") // => false
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.0
 */
export const agentKey = (agentId: string): Hex => keccak256(stringToHex(`bluechip.agent:${agentId}`))

/**
 * Where a policy of the spec is enforced: the session's user operation policy, its fallback action, its execution
 * policy, or a rule the execution policy runs; and the contract that does it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Placement {
  readonly policy: PolicyId
  readonly kind: "userOp" | "action" | "execution" | "rule"
  readonly contract: Address
}

/**
 * Where each policy of `spec` is enforced on `deployment`, in the spec's order.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const placements = (deployment: Deployment, spec: AgentSpec): ReadonlyArray<Placement> =>
  spec.policies.map((entry): Placement => {
    const rule = RULES.find((candidate) => candidate.policy === entry.id)
    if (rule !== undefined) return { policy: entry.id, kind: "rule", contract: deployment.contracts.standardRules }
    switch (entry.id) {
      case "trade":
      case "venues":
        return { policy: entry.id, kind: "userOp", contract: deployment.contracts.tradeGuard }
      case "tradesPerDay":
        return { policy: entry.id, kind: "userOp", contract: RateLimitPolicy.addressV1 }
      case "gasBudget":
        return { policy: entry.id, kind: "userOp", contract: GasPolicy.addressV1 }
      default:
        return { policy: entry.id, kind: "action", contract: AllowPolicy.addressV1 }
    }
  })

/**
 * The EIP-712 types of an EIP-2612 permit, which Circle's paymaster takes as payment in USDC.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const PERMIT_TYPES = {
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    { name: "value", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" }
  ]
} as const

/**
 * The most an agent's key may permit Circle's paymaster to take for one operation's gas: $1.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const MAX_GAS_PERMIT = BigInt(1_000_000)

/**
 * The Namera policies of a session for `spec`, for the agent `agent` (`agentKey`):
 * - calls pass Namera's `AllowPolicy` (`Policy.anyCall`): `TradeGuard` checks every call of every operation more
 *   strictly than an allowlist would (its fallback action refuses a call whose calldata ends with the account's
 *   address, which no venue bluechip lists makes);
 * - `TradeGuard` in both slots with one configuration (`AgentConfig`): it validates each operation (the agent's stocks
 *   and venues from its catalog, its direction and cash limits), then runs around it through `SessionHook`, measuring
 *   what moved and running the agent's rules (`StandardRules`);
 * - the daily trade count and gas budget (Namera's), counted under the agent's key (`usageKey`), so every session of
 *   the agent shares them and a renewal keeps what it used today;
 * - on a network with Circle's paymaster, the key may sign USDC's permit to it for at most `MAX_GAS_PERMIT`, so the
 *   agent's trades can pay gas in USDC without the session changing when the user's gas setting does.
 * Experimental, as Namera's policies are.
 *
 * @stability experimental
 * @category compilation
 * @since 0.0.0
 */
export const compileSession = (deployment: Deployment, spec: AgentSpec, agent: Hex): ReadonlyArray<Policy.Policy> => [
  Policy.anyCall({ unsafe: true }),
  Policy.custom({
    kind: "limit",
    address: deployment.contracts.tradeGuard,
    initData: encodeAgentInit(agentInit(deployment, spec, agent))
  }),
  Policy.execution({
    address: deployment.contracts.tradeGuard,
    initData: encodeAgentInit(agentInit(deployment, spec, agent))
  }),
  Policy.rateLimit({ count: required(spec, tradesPerDay).count, period: "day", usageKey: agent }),
  Policy.gas({ maxCost: required(spec, gasBudget).weiPerDay, period: "day", usageKey: agent }),
  ...(deployment.gas.circlePaymaster === null ? [] : [
    Policy.signTypedData({
      domain: { name: "USD Coin", version: "2", chainId: deployment.chainId, verifyingContract: deployment.usdc },
      types: PERMIT_TYPES,
      primaryType: "Permit",
      message: { spender: deployment.gas.circlePaymaster, value: { lte: MAX_GAS_PERMIT } }
    })
  ])
]

const keyOf = (policy: Policy.Policy) =>
  JSON.stringify(policy, (_, value) => (typeof value === "bigint" ? value.toString() : value))

/**
 * The onchain policies a change of `agent`'s session from `before` to `after` removes and adds: only those whose
 * configuration changed. Counters carry over either way: the session and the agent stay the same.
 *
 * @stability experimental
 * @category constructors
 * @since 0.0.0
 */
export const diffSessions = (deployment: Deployment, agent: Hex, before: AgentSpec, after: AgentSpec): {
  readonly remove: ReadonlyArray<Policy.Policy>
  readonly add: ReadonlyArray<Policy.Policy>
} => {
  const old = compileSession(deployment, before, agent)
  const next = compileSession(deployment, after, agent)
  const oldKeys = old.map(keyOf)
  const nextKeys = next.map(keyOf)
  return {
    remove: old.filter((policy) => !nextKeys.includes(keyOf(policy))),
    add: next.filter((policy) => !oldKeys.includes(keyOf(policy)))
  }
}

/**
 * The session `signer` signs in with `spec`'s policies until `validUntil` (Unix seconds), for the agent `agent`
 * (`agentKey`). Its permission id depends on `salt`: pass the same salt to build the same session again (Namera picks
 * a random one otherwise).
 *
 * @stability experimental
 * @category constructors
 * @since 0.0.0
 */
export const agentSession = (options: {
  readonly deployment: Deployment
  readonly spec: AgentSpec
  readonly agent: Hex
  readonly signer: Address
  readonly validUntil: number
  readonly salt?: Hex | undefined
}): Session.Session =>
  Session.from({
    signer: SessionKey.ecdsa(options.signer),
    validUntil: options.validUntil,
    policies: compileSession(options.deployment, options.spec, options.agent),
    // Every agent's gas goes through a paymaster: Alchemy's sponsorship on paper and Base, or Circle's for USDC. Smart
    // Sessions refuses a session's operation with one unless the session allows it.
    sponsored: true,
    ...(options.salt === undefined ? {} : { salt: options.salt })
  })

/**
 * The owner's call that locks a session: Smart Sessions' `enableSessions`, sent from the account. It must be the
 * owner's operation, not the agent's first one, since `TradeGuard` deploys its configuration as it is set.
 *
 * @stability experimental
 * @category encoding
 * @since 0.0.0
 */
export const lockCalls = (session: Session.Session): ReadonlyArray<{ readonly to: Address; readonly data: Hex }> => [{
  to: SmartSession.addressV1,
  data: encodeFunctionData({
    abi: SmartSession.abiV1,
    functionName: "enableSessions",
    args: [[Session.toSmartSession(session) as never]]
  })
}]

/**
 * The owner's calls that change `agent`'s locked session's policies from `before` to `after` (`diffSessions`), and the
 * session as it will be.
 *
 * @stability experimental
 * @category encoding
 * @since 0.0.0
 */
export const changeCalls = (
  deployment: Deployment,
  grant: Grant.Grant,
  change: { readonly agent: Hex; readonly before: AgentSpec; readonly after: AgentSpec }
) => {
  const update = Grant.updateCalls(grant, diffSessions(deployment, change.agent, change.before, change.after))
  return { calls: ownerCalls(update.calls), session: update.session }
}

/**
 * The owner's calls that renew an agent: lock `session` (a new key) and revoke the grant in force, in one operation.
 *
 * @stability experimental
 * @category encoding
 * @since 0.0.0
 */
export const renewCalls = (grant: Grant.Grant, session: Session.Session) => [
  ...lockCalls(session),
  ...ownerCalls(Grant.revokeCalls(grant))
]

/**
 * The owner's calls that revoke a grant.
 *
 * @stability experimental
 * @category encoding
 * @since 0.0.0
 */
export const revokeCalls = (grant: Grant.Grant) => ownerCalls(Grant.revokeCalls(grant))

// Namera's owner calls send no value, and always carry data.
const ownerCalls = (calls: ReadonlyArray<{ readonly to: Hex; readonly data?: Hex | undefined }>) =>
  calls.map((call) => ({ to: call.to, data: call.data ?? "0x" as Hex }))

/**
 * The grant of a session the owner locked with `lockCalls`, for the agent to trade with and the owner to change or
 * revoke: an installed grant, with no enable signature, so the agent always uses the enabled session.
 *
 * @stability experimental
 * @category constructors
 * @since 0.0.0
 */
export const lockedGrant = Effect.fnUntraced(function*(owner: SmartAccount.SmartAccount, session: Session.Session) {
  const chain = yield* ChainClient
  const prepared = yield* chain.use("prepare grant", () => Grant.prepare({ account: owner, session }))
  return Grant.parse({
    version: 1,
    namespace: "eip155",
    id: Session.getPermissionId(session),
    account: prepared.account,
    accountType: prepared.accountType,
    session,
    chains: prepared.chains.map((entry) => ({ ...entry, signature: "0x" })),
    summary: Session.describe(session)
  })
})

/**
 * A grant after a change landed: the same grant with the changed session.
 *
 * @stability experimental
 * @category constructors
 * @since 0.0.0
 */
export const changedGrant = (grant: Grant.Grant, session: Session.Session): Grant.Grant =>
  Grant.parse({ ...grant, session, summary: Grant.describe({ ...grant, session }) })
