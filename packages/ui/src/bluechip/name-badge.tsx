import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer"
import { useState } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "../components/dropdown-menu.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { toast } from "../components/toast.tsx"
import { CopyIcon } from "../icons/copy-icon.tsx"
import { cn } from "../lib/cn.ts"
import { CopyButton } from "./copy-button.tsx"
import { EnsName } from "./ens-name.tsx"
import { NameAvatar } from "./name-avatar.tsx"

const COPIED_FOR = 1600

export interface NameBadgeProps {
  /** The whole name: `alice.bchip.eth`. */
  readonly name?: string
  /** The address it points to, shown on hover or focus. */
  readonly address?: string
  /**
   * A button that copies the name (`true`, the default), or a menu that copies the name or the address (`menu`, with
   * `address`), where the address isn't shown beside it.
   */
  readonly copy?: boolean | "menu"
  /**
   * The name's avatar (its ENS avatar record, through the server), shown at the start with `address`; the address's
   * butterfly when it doesn't load. Without it, no avatar.
   */
  readonly avatar?: string | undefined
  /** After the copy menu copied the address. */
  readonly onAddressCopied?: () => void
  /** `loading` while the name is read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

/**
 * An account's name under `bchip.eth` (`EnsName`: a long one shortened, the whole name and the address it points to
 * on hover, focus or tap) and a button that copies the name.
 */
export function NameBadge(
  { name = "", address, avatar, copy = true, onAddressCopied, state = "ready", className }: NameBadgeProps
) {
  const withAvatar = avatar !== undefined && address !== undefined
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
        withAvatar && "gap-1.5 pl-1",
        className
      )}
    >
      {withAvatar ? <NameAvatar address={address} src={avatar} size="sm" /> : null}
      <EnsName
        name={name}
        {...(address === undefined ? {} : { address })}
        parentClassName="text-g-500"
        className="text-ink"
      />
      {copy === "menu" && address !== undefined ?
        <NameCopyMenu name={name} address={address} onAddressCopied={onAddressCopied} /> :
        copy === false ?
        <span className="w-2" /> :
        <CopyButton text={name} what="the name" />}
    </span>
  )
}

/**
 * Copy a name, the address it points to or (with `link`) a link to its profile, from one button; a check shows for a
 * moment once copied. `size` `md` sits beside a large name, as a profile's title.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function NameCopyMenu(
  { name, address, link, onAddressCopied, size = "sm" }: Readonly<{
    name: string
    address: string
    link?: string | undefined
    onAddressCopied?: (() => void) | undefined
    size?: "sm" | "md"
  }>
) {
  type What = "name" | "address" | "link"
  const [copied, setCopied] = useState<What | null>(null)
  const settle = useDebouncedCallback(() => setCopied(null), { wait: COPIED_FOR })
  const copy = (what: What) =>
    navigator.clipboard.writeText(what === "name" ? name : what === "address" ? address : link ?? "").then(
      () => {
        setCopied(what)
        settle()
        if (what === "address") onAddressCopied?.()
      },
      () => toast.error(`Couldn't copy the ${what}`, { description: "Select it and copy it by hand." })
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={copied === null ? "Copy the name, the address or the link" : `The ${copied} copied`}
        className={cn(
          "grid shrink-0 cursor-pointer place-items-center rounded-full text-g-500 transition-colors duration-fast ease-brand",
          "hover:bg-g-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-blue data-[popup-open]:bg-g-100",
          size === "md" ? "size-9 bg-white shadow-[0_0_0_1px_rgba(10,11,13,.08)]" : "size-6"
        )}
      >
        <CopyIcon copied={copied !== null} size={size === "md" ? 16 : 12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => void copy("name")}>
          <CopyIcon copied={copied === "name"} size={14} />Copy name
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copy("address")}>
          <CopyIcon copied={copied === "address"} size={14} />Copy address
        </DropdownMenuItem>
        {link === undefined ? null : (
          <DropdownMenuItem onClick={() => void copy("link")}>
            <CopyIcon copied={copied === "link"} size={14} />Copy link
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
