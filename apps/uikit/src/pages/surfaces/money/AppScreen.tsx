// The web app's page frame and its shared page parts (`components/layout/AppPage.tsx`, `PageSection`,
// `ListCardHeader`, `LoadProblem`, `IllustratedEmpty`), laid out as the app lays them out, so a kit screen reads as the
// app's. They live in the web app, which the kit never imports; their insides are `@bluechip/ui`'s components.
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

/** A titled part of a page: its heading, a line on what it holds, and its links on the right. */
export function PageSection({ title, description, actions, children }: {
  readonly title: string
  readonly description?: ReactNode
  readonly actions?: ReactNode
  readonly children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-3">
      <div className="flex min-h-8 flex-wrap items-end justify-between gap-x-4 gap-y-2.5 px-0.5">
        <div className="grid min-w-0 gap-0.5">
          <h2 id={id} className="text-[16px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
          {description === undefined ? null : <p className="text-label-sm text-g-500">{description}</p>}
        </div>
        {actions === undefined ? null : <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/** The head of a card that is a list (holdings, the stocks): its title and its actions, over a rule. */
export function ListCardHeader({ id, title, actions }: {
  readonly id: string
  readonly title: ReactNode
  readonly actions?: ReactNode
}) {
  return (
    <div className="flex min-h-[50px] flex-wrap items-center justify-between gap-2.5 border-b border-g-100 px-4 py-2.5">
      <h2 id={id} className="text-body-sm font-semibold tracking-normal">{title}</h2>
      {actions}
    </div>
  )
}

/** Something that didn't load, said the same way everywhere, with Try again. */
export function LoadProblem({ what, safe = false, variant = "plain", size = "md" }: {
  readonly what: string
  readonly safe?: boolean
  readonly variant?: "plain" | "card"
  readonly size?: "sm" | "md"
}) {
  return (
    <Empty variant={variant === "card" ? "default" : "plain"} size={size}>
      <EmptyDescription>
        We couldn't load {what}. Check your connection and try again.
        {safe ? " Your money is safe, only this view didn't load." : null}
      </EmptyDescription>
      <EmptyContent>
        <Button variant="secondary" size="sm">
          <Icon name="refresh" size={14} />Try again
        </Button>
      </EmptyContent>
    </Empty>
  )
}

/** Nothing here yet, with one of bluechip's illustrations in moving halftone and the way to start. */
export function IllustratedEmpty({ illustration, title, action, size = 140, children }: {
  readonly illustration: IllustrationName
  readonly title: string
  readonly action?: ReactNode
  readonly size?: number
  readonly children: ReactNode
}) {
  return (
    <Empty>
      <Illustration name={illustration} variant="halftone" size={size} animate className="-my-2" />
      <EmptyTitle>{title}</EmptyTitle>
      <EmptyDescription>{children}</EmptyDescription>
      {action === undefined
        ? null
        : <EmptyContent className="flex flex-wrap justify-center gap-2">{action}</EmptyContent>}
    </Empty>
  )
}

/** A dialog's or sheet's head, as it reads open, for showing its body in place. */
export function OverlayHead({ title, description }: { readonly title: string; readonly description: ReactNode }) {
  return (
    <div className="grid gap-1.5 pb-4">
      <h2 className="text-title-3 font-semibold">{title}</h2>
      <p className="text-body-sm text-g-600">{description}</p>
    </div>
  )
}
