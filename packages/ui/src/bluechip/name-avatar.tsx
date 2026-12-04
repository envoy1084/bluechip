import { accountArtSeed } from "@bluechip/domain/art/Art"
import { useState } from "react"
import { cn } from "../lib/cn.ts"
import { AgentAvatar } from "./agent-avatar.tsx"

const SIZES = { sm: "size-[26px]", md: "size-[34px]", lg: "size-11" } as const

/**
 * The props of {@link NameAvatar}.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface NameAvatarProps {
  /** The address the name points to: its butterfly is the avatar when there's no image. */
  readonly address: string
  /** The name's own avatar, when it may have one (an outside ENS name's, through the server). */
  readonly src?: string | undefined
  readonly size?: keyof typeof SIZES
  readonly className?: string
}

/**
 * Who money goes to, as a face: a name's own avatar, or the butterfly drawn from its address when it has none (a
 * bluechip name's avatar is that butterfly), round.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function NameAvatar({ address, src, size = "md", className }: NameAvatarProps) {
  const [failed, setFailed] = useState<string | null>(null)
  const shown = src !== undefined && failed !== src

  return shown ?
    (
      <img
        data-slot="name-avatar"
        src={src}
        alt=""
        onError={() => setFailed(src)}
        className={cn(
          "shrink-0 rounded-full bg-g-50 object-cover shadow-[0_0_0_1px_rgba(10,11,13,.06)]",
          SIZES[size],
          className
        )}
      />
    ) :
    <AgentAvatar seed={accountArtSeed(address)} size={size} className={cn("rounded-full", className)} />
}
