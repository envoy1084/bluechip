// The web app's empty and failed states (`IllustratedEmpty`, `LoadProblem` in `apps/web/src/components/`), built on
// `@bluechip/ui`'s `Empty` the same way.
import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import type { ReactNode } from "react"

/** Nothing here yet, with an illustration in moving halftone, what will appear and the way to start. */
export function IllustratedEmpty({ illustration, title, children, action, size = 140, variant, compact = false }: {
  readonly illustration: IllustrationName
  readonly title: string
  readonly children: ReactNode
  readonly action?: ReactNode
  readonly size?: number
  readonly variant?: "default" | "outline" | "plain"
  readonly compact?: boolean
}) {
  return (
    <Empty variant={variant} size={compact ? "sm" : "md"}>
      <Illustration name={illustration} variant="halftone" size={size} animate className="-my-2" />
      <EmptyTitle>{title}</EmptyTitle>
      <EmptyDescription>{children}</EmptyDescription>
      {action === undefined
        ? null
        : <EmptyContent className="flex flex-wrap justify-center gap-2">{action}</EmptyContent>}
    </Empty>
  )
}

/** Something that didn't load, said the same way everywhere, with Try again. */
export function LoadProblem({ what, size = "md", variant = "plain" }: {
  readonly what: string
  readonly size?: "sm" | "md"
  readonly variant?: "plain" | "card"
}) {
  return (
    <Empty variant={variant === "card" ? "default" : "plain"} size={size}>
      <EmptyDescription>We couldn't load {what}. Check your connection and try again.</EmptyDescription>
      <EmptyContent>
        <Button variant="secondary" size="sm">
          <Icon name="refresh" size={14} />Try again
        </Button>
      </EmptyContent>
    </Empty>
  )
}
