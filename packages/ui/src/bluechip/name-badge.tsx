import { SkeletonBlock } from "../components/skeleton.tsx"
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/tooltip.tsx"
import { cn } from "../lib/cn.ts"
import { CopyButton } from "./copy-button.tsx"

export interface NameBadgeProps {
  /** The whole name: `alice.bchip.eth`. */
  readonly name?: string
  /** The address it points to, shown on hover or focus. */
  readonly address?: string
  /** A button that copies the name. Defaults to true. */
  readonly copy?: boolean
  /** `loading` while the name is read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

/**
 * An account's name under `bchip.eth`, with the address it points to in a tooltip and a button that copies the name.
 */
export function NameBadge({ name = "", address = "", copy = true, state = "ready", className }: NameBadgeProps) {
  if (state === "loading") {
    return (
      <span data-slot="name-badge" data-state="loading" aria-busy className={cn("inline-flex", className)}>
        <SkeletonBlock className="h-8 w-40 rounded-full" />
      </span>
    )
  }

  const dot = name.indexOf(".")
  const handle = dot < 0 ? name : name.slice(0, dot)
  const parent = dot < 0 ? "" : name.slice(dot)

  return (
    <span
      data-slot="name-badge"
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full bg-white py-1 pr-1 pl-3 text-[13.5px] font-[550] surface-field",
        className
      )}
    >
      <Tooltip>
        <TooltipTrigger
          type="button"
          aria-label={`${name}, pointing to ${address}`}
          className="min-w-0 cursor-default truncate rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
        >
          <span className="text-ink">{handle}</span>
          <span className="text-g-500">{parent}</span>
        </TooltipTrigger>
        <TooltipContent className="font-mono text-caption break-all">{address}</TooltipContent>
      </Tooltip>
      {copy ? <CopyButton text={name} what="the name" /> : <span className="w-2" />}
    </span>
  )
}
