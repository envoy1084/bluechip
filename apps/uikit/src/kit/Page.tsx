// How every kit page is laid out: a short header, the page's sections as chips to jump between (the one in view
// marked), then one section per component: the component in its screen (`InContext`), its states switched in place
// (`StateSwitch`), and its props behind a toggle (`UsageNote`).
import { cn } from "@bluechip/ui/lib/cn"
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react"
import { anchorOf } from "./registry.ts"

const Sections = createContext<(name: string) => () => void>(() => () => undefined)

/** A kit page: its title, one line on what it covers, and its sections, with a bar to jump between them. */
export function KitPage({ title, intro, children }: {
  readonly title: string
  readonly intro: ReactNode
  readonly children: ReactNode
}) {
  const [names, setNames] = useState<ReadonlyArray<string>>([])
  const [inView, setInView] = useState<string | undefined>(undefined)
  const register = useCallback((name: string) => {
    setNames((known) => known.includes(name) ? known : [...known, name])
    return () => setNames((known) => known.filter((other) => other !== name))
  }, [])

  // The section nearest the top is the one marked in the bar.
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (visible !== undefined) setInView(visible.target.id)
    }, { rootMargin: "-80px 0px -60% 0px" })
    for (const name of names) {
      const element = document.getElementById(anchorOf(name))
      if (element !== null) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [names])

  return (
    <Sections value={register}>
      <div className="mx-auto max-w-6xl px-4 pb-24 md:px-10">
        <header className="grid gap-1 pt-10 pb-5">
          <h1 className="text-display-3 font-semibold tracking-[-0.035em]">{title}</h1>
          <p className="max-w-[60ch] text-body text-g-600">{intro}</p>
        </header>
        {names.length < 2 ? null : (
          <nav
            aria-label="On this page"
            className="sticky top-14 z-10 -mx-4 mb-2 flex gap-1 overflow-x-auto bg-white/85 px-4 py-2 backdrop-blur [scrollbar-width:none] md:-mx-10 md:px-10"
          >
            {names.map((name) => (
              <a
                key={name}
                href={`#${anchorOf(name)}`}
                aria-current={inView === anchorOf(name) ? "location" : undefined}
                className="shrink-0 rounded-full px-3 py-1 text-label-sm font-medium whitespace-nowrap text-g-600 hover:bg-g-100 hover:text-ink aria-[current=location]:bg-ink aria-[current=location]:text-white"
              >
                {name}
              </a>
            ))}
          </nav>
        )}
        {children}
      </div>
    </Sections>
  )
}

/**
 * One component's section: its name (its anchor, and its chip in the page's bar), one line on what it's for, and its
 * `@bluechip/ui` module (`source`). `usedIn` names the web features that use it.
 */
export function KitSection({ name, purpose, source, usedIn, children }: {
  readonly name: string
  readonly purpose: ReactNode
  readonly source: string
  readonly usedIn?: ReadonlyArray<string> | undefined
  readonly children: ReactNode
}) {
  const register = use(Sections)
  useEffect(() => register(name), [name, register])
  const id = anchorOf(name)
  const [copied, setCopied] = useState(false)

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid min-w-0 scroll-mt-28 gap-4 pt-10">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id={`${id}-title`} className="text-[19px] leading-tight font-semibold tracking-[-0.02em]">{name}</h2>
          <p className="text-body-sm text-g-500">{purpose}</p>
        </div>
        <button
          type="button"
          title={usedIn === undefined || usedIn.length === 0 ? "Copy the module" : `Used in ${usedIn.join(", ")}`}
          onClick={() => {
            void navigator.clipboard.writeText(source).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1200)
            })
          }}
          className="rounded-full bg-g-50 px-[9px] py-[3px] font-mono text-[11.5px] text-g-500 shadow-[inset_0_0_0_1px_var(--color-g-200)] hover:text-ink"
        >
          {copied ? "Copied" : source}
        </button>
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

/** A component's props and copy rules, closed until asked for. `when` is one line. */
export function UsageNote({ when, props, copy }: {
  readonly when: ReactNode
  readonly props?: ReadonlyArray<readonly [name: string, description: string]> | undefined
  readonly copy?: ReadonlyArray<string> | undefined
}) {
  return (
    <details className="group rounded-lg text-body-sm text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)] open:bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-label-sm font-medium text-g-600 hover:text-ink">
        <span>{when}</span>
        <span className="text-g-400 group-open:rotate-180" aria-hidden="true">⌄</span>
      </summary>
      <div className="grid gap-3 px-4 pb-4 md:grid-cols-2">
        {props === undefined ? null : (
          <dl className="grid content-start gap-1">
            {props.map(([name, description]) => (
              <div key={name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3">
                <dt>
                  <code className="text-[12.5px] font-[550] text-ink">{name}</code>
                </dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        )}
        {copy === undefined ? null : (
          <ul className="grid content-start list-disc gap-0.5 pl-5">
            {copy.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        )}
      </div>
    </details>
  )
}
