import type { ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { AllocationBar, allocationColor, type AllocationPart } from "./allocation-bar.tsx"
import { StatusPill, type StatusTone } from "./status-pill.tsx"

const NO_PARTS: ReadonlyArray<AllocationPart> = []

/**
 * The props of {@link ProfileHoldings}.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface ProfileHoldingsProps {
  /** What the account holds, in whole percents, biggest first; cash and the rest folded together last. */
  readonly parts?: ReadonlyArray<AllocationPart>
  readonly state?: "ready" | "loading"
  readonly className?: string
}

/**
 * What an account holds on its public profile: one strip in the stocks' own colors and a legend of each part's share.
 * Percents only, never dollars.
 *
 * **Example** (Mostly Nvidia)
 *
 * ```tsx
 * import { ProfileHoldings } from "@bluechip/ui/bluechip/account-profile"
 *
 * <ProfileHoldings parts={[{ id: "NVDA", label: "Nvidia", percent: 61 }, { id: "cash", label: "Cash", percent: 39 }]} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function ProfileHoldings({ parts = NO_PARTS, state = "ready", className }: ProfileHoldingsProps) {
  const loading = state === "loading"
  return (
    <div
      data-slot="profile-holdings"
      data-state={state}
      className={cn("grid gap-4 rounded-xl bg-white p-5 shadow-e2", className)}
    >
      <AllocationBar state={loading ? "loading" : "ready"} parts={parts} label="What it holds" size="lg" />
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
        {loading ?
          [0, 1, 2].map((index) => (
            <li key={index}>
              <SkeletonBlock className="h-5 w-28 rounded-sm" />
            </li>
          )) :
          parts.map((part) => (
            <li key={part.id} className="flex min-w-0 items-center gap-2 text-label">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: allocationColor(part.id) }}
              />
              <span className="truncate text-g-700">{part.label}</span>
              <span className="ml-auto font-medium tabular-nums text-ink">{part.percent}%</span>
            </li>
          ))}
      </ul>
    </div>
  )
}

/**
 * One of an account's public agents, as its profile lists it.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface ProfileAgentView {
  readonly name: string
  /** Its full name: `momentum.alice.bchip.eth`. */
  readonly fullName: string
  /** Its butterfly: the image its name points to, or an `AgentAvatar` drawn from its seed. */
  readonly art: ReactNode
  readonly status: { readonly label: string; readonly tone: StatusTone }
  /** Its name's records match what Base holds for it. */
  readonly verified: boolean
  /** Listed on ERC-8004. */
  readonly listed: boolean
}

const NO_AGENTS: ReadonlyArray<ProfileAgentView> = []

/**
 * The props of {@link ProfileAgents}.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface ProfileAgentsProps {
  readonly agents?: ReadonlyArray<ProfileAgentView>
  readonly state?: "ready" | "loading"
  /** Wraps each row in a link to the agent's profile (the app's router link). */
  readonly renderLink: (agent: ProfileAgentView, children: ReactNode) => ReactNode
  /** What shows when it has none. */
  readonly empty?: ReactNode
  readonly className?: string
}

/**
 * An account's public agents on its profile: each with its butterfly, name, where it stands and whether its rules are
 * checked on chain, leading to its own profile.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function ProfileAgents(
  { agents = NO_AGENTS, state = "ready", renderLink, empty, className }: ProfileAgentsProps
) {
  if (state === "loading") {
    return (
      <div data-slot="profile-agents" data-state="loading" className={cn("grid gap-2", className)}>
        {[0, 1].map((index) => <SkeletonBlock key={index} className="h-[72px] rounded-xl" />)}
      </div>
    )
  }
  if (agents.length === 0) return empty === undefined ? null : <>{empty}</>

  return (
    <ul data-slot="profile-agents" data-state="ready" className={cn("grid gap-2", className)}>
      {agents.map((agent) => (
        <li key={agent.fullName}>
          {renderLink(
            agent,
            <span className="flex items-center gap-3.5 rounded-xl bg-white p-3.5 shadow-e1 transition-shadow duration-base hover:shadow-e2">
              <span className="flex size-11 shrink-0 overflow-hidden rounded-[10px]">{agent.art}</span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate text-body font-semibold text-ink">{agent.name}</span>
                <span className="truncate text-label-sm text-g-500" title={agent.fullName}>{agent.fullName}</span>
              </span>
              <span className="hidden shrink-0 flex-wrap justify-end gap-1.5 sm:flex">
                {agent.verified ? <StatusPill tone="positive" icon="check">Checked on chain</StatusPill> : null}
                {agent.listed ? <StatusPill tone="neutral">ERC-8004</StatusPill> : null}
                <StatusPill tone={agent.status.tone} dot>{agent.status.label}</StatusPill>
              </span>
              <Icon name="chevron-right" size={16} className="shrink-0 text-g-400" />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
