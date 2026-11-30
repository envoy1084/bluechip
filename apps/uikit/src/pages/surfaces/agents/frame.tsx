// The web app's page frame and shared page parts (`components/layout/AppPage.tsx`, `SectionHeader`,
// `IllustratedEmpty`, `LoadProblem`), laid out as the app lays them out, for the agent pages' screens. They live in the
// web app, which the kit never imports; their insides are `@bluechip/ui`'s components.
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useId } from "react"

/** A signed-in page: the top bar with its icon, title and actions, then the page body at its width. */
export function AppScreen({ title, sub, icon, actions, width = "default", phone = false, children }: {
  readonly title: string
  readonly sub?: ReactNode
  readonly icon?: ReactNode
  readonly actions?: ReactNode
  readonly width?: "default" | "wide"
  /** At a phone's width: the logo in the bar, the page's tighter padding. */
  readonly phone?: boolean
  readonly children: ReactNode
}) {
  return (
    <div className="grid min-h-[420px] content-start bg-canvas">
      <header
        className={cn(
          "flex min-h-[60px] items-center justify-between gap-3 border-b border-ink/6 bg-canvas/90 py-2.5",
          phone ? "px-4" : "px-7"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {phone ? <LogoMark /> : null}
          {icon}
          <div className="grid min-w-0">
            <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
            {sub === undefined ? null : <span className="truncate text-label-sm text-g-500">{sub}</span>}
          </div>
        </div>
        {actions === undefined ? null : <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      <div className={cn("grid content-start", phone ? "px-4 pt-[18px] pb-7" : "px-8 pt-7 pb-14")}>
        <div className={cn("mx-auto grid w-full gap-[18px]", width === "wide" ? "max-w-[1040px]" : "max-w-[760px]")}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** The head of a part of a page: its title, one line on what it holds, and its actions on the right. */
export function SectionHead({ id, title, description, actions, level = "h3" }: {
  readonly id?: string
  readonly title: ReactNode
  readonly description?: ReactNode
  readonly actions?: ReactNode
  readonly level?: "h2" | "h3"
}) {
  const Heading = level
  return (
    <div className="flex min-h-8 flex-wrap items-end justify-between gap-x-4 gap-y-2.5 px-0.5">
      <div className="grid min-w-0 gap-0.5">
        <Heading id={id} className="text-[16px] font-semibold tracking-[-0.015em] text-ink">{title}</Heading>
        {description === undefined ? null : <p className="text-label-sm text-g-500">{description}</p>}
      </div>
      {actions === undefined ? null : <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

/** A titled part of a page: `SectionHead` over its body. */
export function PageSection({ title, description, actions, children }: {
  readonly title: ReactNode
  readonly description?: ReactNode
  readonly actions?: ReactNode
  readonly children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-3">
      <SectionHead id={id} title={title} description={description} actions={actions} />
      {children}
    </section>
  )
}

/** Nothing here yet, said with an illustration in moving halftone, what will appear and the way to start. */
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
export function LoadProblem({ what, variant = "plain", size = "md" }: {
  readonly what: string
  readonly variant?: "plain" | "card"
  readonly size?: "sm" | "md"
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

/** A Face ID the kit stands in for: it passes after a moment. */
export const faceId = () => new Promise<void>((resolve) => setTimeout(resolve, 1200))
