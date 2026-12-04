import type { ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { cn } from "../lib/cn.ts"
import { CopyButton } from "./copy-button.tsx"
import { EnsName } from "./ens-name.tsx"
import { StatusPill } from "./status-pill.tsx"

/** How an agent's name stands against Base: its records match the chain, one doesn't, or it isn't known (yet). */
export type AgentNameCheck = "verified" | "mismatch" | "unknown"

export interface AgentNameProps {
  /** The agent's name: `momentum.alice.bchip.eth`. */
  readonly name?: string
  /** The check against Base; `unknown` (while it's read, or it couldn't be) shows no badge. */
  readonly check?: AgentNameCheck
  /** A way to its public profile, as a link the screen renders ("View profile"). */
  readonly profile?: ReactNode
  /** `loading` while the name is read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

/**
 * An agent's name on its page: the name (shortened to fit, whole on hover, focus or tap) with Copy, the check against
 * Base as a badge ("Checked on chain", or "Doesn't match the chain"), and the way to its public profile.
 */
export function AgentName(
  { name = "", check = "unknown", profile, state = "ready", className }: AgentNameProps
) {
  if (state === "loading") {
    return (
      <span data-slot="agent-name" data-state="loading" aria-busy className={cn("inline-flex", className)}>
        <SkeletonBlock className="h-5 w-48 rounded-sm" />
      </span>
    )
  }

  return (
    <span
      data-slot="agent-name"
      data-check={check}
      className={cn("flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-label", className)}
    >
      <span className="flex max-w-full min-w-0 items-center gap-1 font-medium text-g-700">
        <EnsName name={name} parentClassName="text-g-500" />
        <CopyButton text={name} what="the name" />
      </span>
      {check === "verified" ? <StatusPill tone="positive" icon="check">Checked on chain</StatusPill> : null}
      {check === "mismatch" ? <StatusPill tone="negative" icon="warning">Doesn't match the chain</StatusPill> : null}
      {profile}
    </span>
  )
}
