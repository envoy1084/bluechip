import { Illustration, type IllustrationName } from "../illustrations/illustration.tsx"
import { cn } from "../lib/cn.ts"
import { agentAvatarVariants } from "./agent-avatar.tsx"

/**
 * A small pixel illustration on the same raised tile as an agent's butterfly, leading a row the way a stock's chip
 * does: a deposit's chip stack, an automation's calendar. Decorative, since the row says what it is.
 */
export function IllustrationTile(
  { name, className }: Readonly<{ name: IllustrationName; className?: string }>
) {
  return (
    <span aria-hidden className={cn(agentAvatarVariants({ size: "md" }), "mt-0.5 self-start", className)}>
      <Illustration name={name} size={22} label="" />
    </span>
  )
}
