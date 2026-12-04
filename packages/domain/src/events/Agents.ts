/**
 * An agent's life: created, locked onchain, changed, renewed, paused and resumed, revoked or expired.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AgentId } from "../Ids.ts"
import { GuardScope } from "../policies/Scope.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const AgentEvents = {
  AgentCreated: { agentId: AgentId, template: Schema.NullOr(Schema.String), lane: Schema.Int },
  AgentLocked: { agentId: AgentId, userOpHash: Schema.String, scope: GuardScope, lockedUntil: Schema.DateTimeUtc },
  AgentChanged: { agentId: AgentId, userOpHash: Schema.String, looser: Schema.Boolean },
  AgentRenewed: { agentId: AgentId, userOpHash: Schema.String, lockedUntil: Schema.DateTimeUtc },
  AgentPaused: { agentId: AgentId, by: Schema.Literals(["owner", "system"]) },
  AgentResumed: { agentId: AgentId },
  AgentRevoked: { agentId: AgentId, userOpHash: Schema.String },
  AgentExpired: { agentId: AgentId },
  /** Made public, or not: its rules shown on its name and profile, and copyable. */
  AgentPublished: { agentId: AgentId },
  AgentUnpublished: { agentId: AgentId },
  /** Made as a copy of a public agent, by its name. */
  AgentCopied: { agentId: AgentId, from: Schema.String },
  /** Listed on ERC-8004's Identity Registry: its id there, as a decimal string. */
  AgentListed: { agentId: AgentId, erc8004Id: Schema.String },
  /** A session on the account that bluechip didn't make (none of its agents', recovery's or the guard's). */
  ForeignSessionFound: { permissionId: Schema.String }
}
