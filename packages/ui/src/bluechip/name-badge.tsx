import { SkeletonBlock } from "../components/skeleton.tsx"
import { cn } from "../lib/cn.ts"
import { CopyButton } from "./copy-button.tsx"
import { EnsName } from "./ens-name.tsx"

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
 * An account's name under `bchip.eth` (`EnsName`: a long one shortened, the whole name and the address it points to
 * on hover, focus or tap) and a button that copies the name.
 */
export function NameBadge({ name = "", address, copy = true, state = "ready", className }: NameBadgeProps) {
  if (state === "loading") {
    return (
      <span data-slot="name-badge" data-state="loading" aria-busy className={cn("inline-flex", className)}>
        <SkeletonBlock className="h-8 w-40 rounded-full" />
      </span>
    )
  }

  return (
    <span
      data-slot="name-badge"
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full bg-white py-1 pr-1 pl-3 text-[13.5px] font-[550] surface-field",
        className
      )}
    >
      <EnsName
        name={name}
        {...(address === undefined ? {} : { address })}
        parentClassName="text-g-500"
        className="text-ink"
      />
      {copy ? <CopyButton text={name} what="the name" /> : <span className="w-2" />}
    </span>
  )
}
