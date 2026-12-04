// What a line of "Needs you" is: how pressing, what it says and where its button leads, and the facts every source
// reads it from.
import type { DismissibleNeed } from "@bluechip/domain/Account"
import type { Agent } from "@bluechip/domain/agents/Agent"
import type { Automation } from "@bluechip/domain/automations/Automation"
import type { AgentId, AutomationId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { AccountRecovery } from "@bluechip/domain/recovery/Recovery"

/** How pressing it is: act now, have a look soon, or worth knowing. */
export type Tone = "urgent" | "warn" | "info"

/** Where its button leads. */
type NeedAction =
  | { readonly _tag: "approvals" }
  | { readonly _tag: "security" }
  | { readonly _tag: "agent"; readonly agentId: AgentId }
  | { readonly _tag: "agents" }
  | { readonly _tag: "newAgent" }
  | { readonly _tag: "automation"; readonly automationId: AutomationId }
  | { readonly _tag: "automations" }
  | { readonly _tag: "name" }

export interface Need {
  readonly key: string
  readonly tone: Tone
  readonly title: string
  readonly detail: string
  readonly action: NeedAction
  readonly actionLabel: string
}

/** An automation as its list reads it: why it needs a look, or `null`. */
export interface AutomationAttention {
  readonly automation: Pick<Automation, "id" | "name">
  readonly attention: string | null
}

export interface NeedsFacts {
  readonly approvals: ReadonlyArray<Pick<Intent, "agentId" | "expiresAt">>
  readonly agents: ReadonlyArray<Pick<Agent, "id" | "name" | "status" | "paused" | "lockedUntil">>
  readonly automations: ReadonlyArray<AutomationAttention>
  /** `null` while it loads. */
  readonly recovery: Pick<AccountRecovery, "key" | "request"> | null
  /** Cash in USDC units; `null` while it loads. */
  readonly cash: bigint | null
  /** Settled in: the getting-started checklist is gone, so what it would say shows here. */
  readonly settled: boolean
  /** Whether you have a name under bchip.eth; `null` while it loads or can't be read. */
  readonly hasName: boolean | null
  /** The suggestions you dismissed for good (`User.dismissedNeeds`). */
  readonly dismissed: ReadonlyArray<DismissibleNeed>
}

/** "Apple", "Apple and Nvidia", "Apple, Nvidia and Tesla". */
export const names = (list: ReadonlyArray<string>) =>
  list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`
