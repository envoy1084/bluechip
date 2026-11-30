// The web app's signed-in page frame (`apps/web/src/components/layout/AppPage.tsx`: its top bar and body widths), drawn
// for the kit: the web frame reads the live connection, so it stays in the app. Everything inside it is `@bluechip/ui`.
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"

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
