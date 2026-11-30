// The web app's page frames, drawn here from `@bluechip/ui` the way `apps/web/src/components/layout/` lays them out
// (`AppPage`, `SettingsSection`), so the account pages' screens sit in the frame they ship in. Layout only: the
// components inside are the real ones.
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Button } from "@bluechip/ui/components/button"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"

/** A signed-in page (the web's `AppPage`): the top bar with its title and actions, then the body in one column. */
export function AppScreen({ title, sub, actions, width = "default", children }: {
  readonly title: string
  readonly sub?: ReactNode
  readonly actions?: ReactNode
  readonly width?: "default" | "wide"
  readonly children: ReactNode
}) {
  return (
    <div className="bg-canvas">
      <header className="flex min-h-[60px] items-center justify-between gap-3 border-b border-ink/6 bg-canvas/90 px-4 py-2.5 md:px-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button variant="ghost" size="icon-sm" aria-label="Toggle sidebar" className="-ml-1.5">
            <Icon name="sidebar" size={18} />
          </Button>
          <LogoMark className="md:hidden" />
          <div className="grid min-w-0">
            <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
            {sub === undefined ? null : <span className="truncate text-label-sm text-g-500">{sub}</span>}
          </div>
        </div>
        {actions === undefined ? null : <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      <div className="grid content-start px-4 pt-[18px] pb-7 md:px-8 md:pt-7 md:pb-14">
        <div className={cn("mx-auto grid w-full gap-[18px]", width === "wide" ? "max-w-[1040px]" : "max-w-[760px]")}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** A card of settings (the web's `SettingsSection`): illustration, title, what it's for, `action`, then its rows. */
export function SettingsSection({ title, description, illustration, action, children }: {
  readonly title: string
  readonly description?: string
  readonly illustration?: IllustrationName
  readonly action?: ReactNode
  readonly children?: ReactNode
}) {
  return (
    <section aria-label={title} className="rounded-lg bg-white px-[22px] pt-0.5 pb-1 shadow-e2">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-5 gap-y-3 pt-[18px] pb-3.5",
          children !== undefined && "border-b border-g-100"
        )}
      >
        <div className="flex min-w-0 flex-[1_1_260px] items-center gap-3.5">
          {illustration === undefined ? null : <Illustration name={illustration} size={48} className="shrink-0" />}
          <div className="grid gap-1">
            <h3 className="text-base font-semibold tracking-[-0.02em]">{title}</h3>
            {description === undefined ? null : <p className="text-[13.5px] text-g-600">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** One setting (the web's `SettingsRow`): its icon, title and description, and what it offers on the right. */
export function SettingsRow({ title, description, icon, children }: {
  readonly title: ReactNode
  readonly description?: ReactNode
  readonly icon?: IconName
  readonly children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-g-100 py-3.5 last:border-b-0">
      <div className="flex min-w-0 flex-[1_1_260px] items-start gap-3">
        {icon === undefined ?
          null :
          (
            <span className="grid size-[38px] shrink-0 place-items-center rounded-[11px] bg-[linear-gradient(180deg,#fff,#f1f3f6)] text-g-600 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.08)]">
              <Icon name={icon} size={18} />
            </span>
          )}
        <div className="grid min-w-0 gap-0.5">
          <b className="inline-flex items-center gap-2 text-sm font-semibold">{title}</b>
          {description === undefined ? null : <span className="text-[13px] text-g-500">{description}</span>}
        </div>
      </div>
      {children}
    </div>
  )
}
