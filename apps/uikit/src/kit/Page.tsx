// How every kit page is laid out: a page header, then one section per component, each showing the component in the
// screen it lives in (`InContext`), its states switched in place (`StateSwitch`), and when to use it (`UsageNote`).
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { anchorOf } from "./registry.ts"

/** A kit page: its title, what it covers, and its sections. */
export function KitPage({ title, intro, children }: {
  readonly title: string
  readonly intro: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div className="mx-auto grid max-w-6xl gap-2 px-4 py-10 md:px-10">
      <header className="grid gap-2 pb-6">
        <h1 className="text-display-3 font-semibold tracking-[-0.035em]">{title}</h1>
        <p className="max-w-[68ch] text-body-lg text-g-600">{intro}</p>
      </header>
      {children}
    </div>
  )
}

/**
 * One component's section: its name (also its anchor, which the search links to), what it's for, where it comes from
 * (`source`, its `@bluechip/ui` module) and where the web app uses it (`usedIn`, the features).
 */
export function KitSection({ name, purpose, source, usedIn, children }: {
  readonly name: string
  readonly purpose: ReactNode
  readonly source: string
  readonly usedIn?: ReadonlyArray<string> | undefined
  readonly children: ReactNode
}) {
  const id = anchorOf(name)
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid min-w-0 scroll-mt-6 gap-4 border-t border-ink/7 py-9"
    >
      <header className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:gap-4">
        <div className="grid gap-1">
          <h2 id={`${id}-title`} className="text-[19px] leading-tight font-semibold tracking-[-0.02em]">{name}</h2>
          <p className="max-w-[68ch] text-body-sm text-g-600">{purpose}</p>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <code className="rounded-full bg-g-50 px-[9px] py-[3px] text-[11.5px] font-[550] text-g-500 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
            {source}
          </code>
          {usedIn === undefined || usedIn.length === 0 ?
            null :
            <span className="text-caption text-g-500">Used in {usedIn.join(", ")}</span>}
        </div>
      </header>
      {children}
    </section>
  )
}

const FRAMES = {
  // A phone's width: most of the app is read on one.
  phone: "mx-auto w-full max-w-[400px] rounded-[28px] bg-g-50 p-4 shadow-e2",
  // A card on the app's page background.
  card: "w-full rounded-xl bg-g-50 p-5 md:p-8",
  // A whole page at desktop width.
  page: "w-full overflow-hidden rounded-xl bg-white shadow-e2",
  // A sheet's or a dialog's width, over the page.
  sheet: "mx-auto w-full max-w-[480px] rounded-2xl bg-white p-5 shadow-e3"
} as const

/** A component as it sits in its screen: on the app's background, at the width it's used at. */
export function InContext({ frame = "card", className, children }: {
  readonly frame?: keyof typeof FRAMES | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}) {
  return <div className={cn(FRAMES[frame], className)}>{children}</div>
}

/** When to use a component, its props in words, and the copy rules it follows. */
export function UsageNote({ when, props, copy }: {
  readonly when: ReactNode
  readonly props?: ReadonlyArray<readonly [name: string, description: string]> | undefined
  readonly copy?: ReadonlyArray<string> | undefined
}) {
  return (
    <div className="grid gap-3 rounded-lg bg-white p-4 text-body-sm text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid content-start gap-1">
        <span className="text-label-sm font-semibold text-g-500">When to use it</span>
        <p>{when}</p>
        {copy === undefined ? null : (
          <ul className="mt-2 grid list-disc gap-0.5 pl-5">
            {copy.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        )}
      </div>
      {props === undefined ? null : (
        <dl className="grid content-start gap-1">
          <span className="text-label-sm font-semibold text-g-500">Props</span>
          {props.map(([name, description]) => (
            <div key={name} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3">
              <dt>
                <code className="text-[12.5px] font-[550] text-ink">{name}</code>
              </dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
