import { Tabs as BaseTabs } from "@base-ui/react/tabs"
import { useRender } from "@base-ui/react/use-render"
import { type ComponentProps, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from "react"
import { cn } from "../lib/cn.ts"

export interface TabsProps extends BaseTabs.Root.Props {
  /** `underline` for page-level views, `segmented` for a compact switch inside a card. */
  readonly variant?: "underline" | "segmented"
}

/** Switch between views of the same thing. Arrow keys move and select, Home and End jump. */
export function Tabs({ variant = "underline", className, ...props }: TabsProps) {
  return (
    <BaseTabs.Root
      data-slot="tabs"
      data-variant={variant}
      className={cn("group/tabs grid w-full min-w-0 gap-4", className)}
      {...props}
    />
  )
}

/**
 * A bar of tabs scrolls sideways when it's wider than its room (on a phone), its edges faded where there's more to
 * scroll to, so a cut-off tab reads as "more this way", never as a broken bar.
 */
const EDGE_FADE = cn(
  "[--fade-after:0px] [--fade-before:0px] data-more-after:[--fade-after:24px] data-more-before:[--fade-before:24px]",
  "[mask-image:linear-gradient(to_right,transparent,#000_var(--fade-before),#000_calc(100%-var(--fade-after)),transparent)]"
)

/** Marks a sideways scroller with `data-more-before` and `data-more-after` while there's more out of sight. */
function useScrollEdges(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const bar = ref.current
    if (bar === null) return
    const mark = () => {
      bar.toggleAttribute("data-more-before", bar.scrollLeft > 1)
      bar.toggleAttribute("data-more-after", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1)
    }

    mark()
    bar.addEventListener("scroll", mark, { passive: true })
    // Its tabs change width as their counts load, and the bar as the page does.
    const resize = new ResizeObserver(mark)
    resize.observe(bar)
    for (const child of bar.children) resize.observe(child)
    return () => {
      bar.removeEventListener("scroll", mark)
      resize.disconnect()
    }
  }, [ref])
}

export function TabsList({ className, children, activateOnFocus = true, ...props }: BaseTabs.List.Props) {
  const list = useRef<HTMLDivElement>(null)
  useScrollEdges(list)
  return (
    <BaseTabs.List
      ref={list}
      data-slot="tabs-list"
      activateOnFocus={activateOnFocus}
      className={cn(
        "relative flex overflow-x-auto [scrollbar-width:none]",
        EDGE_FADE,
        "group-data-[variant=underline]/tabs:gap-[22px] group-data-[variant=underline]/tabs:shadow-[inset_0_-1px_0_var(--color-g-200)]",
        "group-data-[variant=segmented]/tabs:w-fit group-data-[variant=segmented]/tabs:max-w-full group-data-[variant=segmented]/tabs:rounded-[11px] group-data-[variant=segmented]/tabs:bg-g-100 group-data-[variant=segmented]/tabs:p-[3px] group-data-[variant=segmented]/tabs:shadow-[inset_0_0_0_1px_rgba(10,11,13,.04)]",
        className
      )}
      {...props}
    >
      {children}
      <BaseTabs.Indicator
        data-slot="tabs-indicator"
        className={cn(
          "absolute left-0 w-(--active-tab-width) translate-x-(--active-tab-left) transition-[translate,width] duration-base ease-brand",
          "group-data-[variant=underline]/tabs:bottom-0 group-data-[variant=underline]/tabs:h-0.5 group-data-[variant=underline]/tabs:rounded-full group-data-[variant=underline]/tabs:bg-blue",
          "group-data-[variant=segmented]/tabs:top-[3px] group-data-[variant=segmented]/tabs:bottom-[3px] group-data-[variant=segmented]/tabs:rounded-[8px] group-data-[variant=segmented]/tabs:bg-[linear-gradient(180deg,#fff,#f9fafb)]",
          "group-data-[variant=segmented]/tabs:shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_0_0_1px_rgba(10,11,13,.08),0_1px_2px_rgba(10,11,13,.06)]"
        )}
      />
    </BaseTabs.List>
  )
}

export function TabsTab({ className, ...props }: BaseTabs.Tab.Props) {
  return (
    <BaseTabs.Tab
      data-slot="tabs-tab"
      className={cn(
        "relative z-1 inline-flex cursor-pointer items-center gap-[7px] font-[550] whitespace-nowrap text-g-500 outline-none",
        "transition-colors duration-fast ease-brand hover:text-ink data-active:text-ink",
        "data-disabled:cursor-not-allowed data-disabled:opacity-40 data-disabled:hover:text-g-500",
        "focus-visible:rounded-[8px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue",
        "group-data-[variant=underline]/tabs:h-10 group-data-[variant=underline]/tabs:px-0.5 group-data-[variant=underline]/tabs:text-body-sm",
        "group-data-[variant=segmented]/tabs:h-[30px] group-data-[variant=segmented]/tabs:rounded-[8px] group-data-[variant=segmented]/tabs:px-3.5 group-data-[variant=segmented]/tabs:text-[13.5px]",
        className
      )}
      {...props}
    />
  )
}

/** A small count after a tab's label, such as unread activity. */
export function TabsCount({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="tabs-count"
      className={cn(
        "rounded-full bg-g-100 px-1.5 text-[11.5px] leading-[18px] font-semibold text-g-600 tabular-nums",
        className
      )}
      {...props}
    />
  )
}

export function TabsPanel({ className, ...props }: BaseTabs.Panel.Props) {
  return (
    <BaseTabs.Panel
      data-slot="tabs-panel"
      className={cn(
        "text-body-sm outline-none focus-visible:rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue",
        className
      )}
      {...props}
    />
  )
}

/**
 * Tabs that are links, for pages of their own (an agent's overview, journal, usage): the segmented look, as a `nav`
 * of links. Each `TabsLink` takes the router's link as `render`; the router marks the current one
 * (`data-status="active"` or `aria-current="page"`).
 */
export function TabsNav(
  { className, children, ...props }: Omit<ComponentProps<"nav">, "ref"> & { readonly children: ReactNode }
) {
  const nav = useRef<HTMLElement>(null)
  useScrollEdges(nav)

  // On a phone the tabs scroll sideways: the current page's tab stays in sight after every navigation.
  useLayoutEffect(() => {
    const bar = nav.current
    const current = bar?.querySelector<HTMLElement>("[aria-current=page], [data-status=active]")
    if (bar === null || current === null || current === undefined) return
    const start = current.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft
    const end = start + current.offsetWidth
    if (start < bar.scrollLeft) bar.scrollLeft = start - 8
    else if (end > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = end - bar.clientWidth + 8
  })

  return (
    <nav
      ref={nav}
      data-slot="tabs-nav"
      className={cn("-mx-1 max-w-full overflow-x-auto px-1 [scrollbar-width:none]", EDGE_FADE, className)}
      {...props}
    >
      <ul className="flex w-max gap-0.5 rounded-[11px] bg-g-100 p-[3px] shadow-[inset_0_0_0_1px_rgba(10,11,13,.04)]">
        {children}
      </ul>
    </nav>
  )
}

export function TabsLink({ className, render, ...props }: useRender.ComponentProps<"a">) {
  const link = useRender({
    defaultTagName: "a",
    render,
    props: {
      ...props,
      "data-slot": "tabs-link",
      className: cn(
        "inline-flex h-[30px] items-center gap-[7px] rounded-[8px] px-3.5 text-[13.5px] font-[550] whitespace-nowrap text-g-500 outline-none",
        "transition-[background,color,box-shadow] duration-fast ease-brand hover:text-ink",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue",
        "data-[status=active]:bg-[linear-gradient(180deg,#fff,#f9fafb)] data-[status=active]:text-ink aria-[current=page]:bg-[linear-gradient(180deg,#fff,#f9fafb)] aria-[current=page]:text-ink",
        "data-[status=active]:shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_0_0_1px_rgba(10,11,13,.08),0_1px_2px_rgba(10,11,13,.06)] aria-[current=page]:shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_0_0_1px_rgba(10,11,13,.08),0_1px_2px_rgba(10,11,13,.06)]",
        className
      )
    }
  })
  return <li>{link}</li>
}
