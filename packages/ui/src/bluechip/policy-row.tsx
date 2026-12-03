import { type ReactNode, useId } from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.tsx"
import { FieldHelp } from "../components/fields/field-help.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

export interface PolicyRowProps {
  readonly title: string
  /** What it lets the agent do now, in one line: "Trade up to $100 at a time, and ask you before anything bigger." */
  readonly summary: ReactNode
  /** Beside the title, such as how it compares with the rules in force ("Tighter"). */
  readonly badge?: ReactNode
  /** What it means, behind an (i) beside the title. */
  readonly help?: string | undefined
  /** What blocks locking it. A row with a problem stays open. */
  readonly problem?: string | undefined
  /** At the row's end, beside the Edit toggle: the switch that adds or removes an optional rule. */
  readonly control?: ReactNode
  /** Off: a rule the agent doesn't carry. It reads muted and doesn't open. */
  readonly off?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (open: boolean) => void
  /** The editor, shown once the row is open. */
  readonly children?: ReactNode
  readonly className?: string
}

/**
 * One rule of an agent, folded to a line that says what it does now; Edit opens its editor. A problem opens it and
 * says what to fix, so nothing that blocks locking hides behind a fold. An optional rule carries its switch.
 */
export function PolicyRow(
  { title, summary, badge, help, problem, control, off = false, open, defaultOpen, onOpenChange, children, className }:
    PolicyRowProps
) {
  const id = useId()
  const forced = problem !== undefined && !off

  return (
    <Collapsible
      data-slot="policy-row"
      data-off={off || undefined}
      data-problem={forced || undefined}
      {...(off ? { open: false } : forced ? { open: true } : open === undefined ? {} : { open })}
      {...(defaultOpen === undefined ? {} : { defaultOpen })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
      className={cn("border-b border-g-100 last:border-b-0", className)}
    >
      {/* The trigger stretches over the whole header, so the row opens anywhere; the (i) and the switch sit above it. */}
      <div className="relative flex items-center gap-3 pr-[18px]">
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3.5 pl-[18px]">
          <span className="grid min-w-0 gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span
                  id={`${id}-title`}
                  className={cn("text-[14px] font-semibold text-ink", off && "font-medium text-g-700")}
                >
                  {title}
                </span>
                {help === undefined ? null : (
                  <span className="relative z-10 inline-flex">
                    <FieldHelp label={title} help={help} />
                  </span>
                )}
              </span>
              {badge}
            </span>
            <span
              id={`${id}-summary`}
              // A phone has room for only a few words on the line, so the summary wraps there rather than cut off.
              className={cn("text-label text-pretty text-g-500 sm:truncate", forced && "font-medium text-loss")}
            >
              {forced ? problem : summary}
            </span>
          </span>
          <CollapsibleTrigger
            disabled={off}
            aria-labelledby={`${id}-title ${id}-summary`}
            className="group/row inline-flex cursor-pointer items-center gap-1 text-label-sm font-medium text-g-500 after:absolute after:inset-0 hover:text-blue focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-blue disabled:cursor-default"
          >
            {off || forced ? null : (
              <>
                <span className="group-data-panel-open/row:hidden">Edit</span>
                <span className="hidden group-data-panel-open/row:inline">Close</span>
                <Icon
                  name="chevron-down"
                  size={14}
                  className="transition-transform duration-base ease-brand group-data-panel-open/row:rotate-180"
                />
              </>
            )}
          </CollapsibleTrigger>
        </div>
        {control === undefined ? null : <span className="relative z-10 inline-flex">{control}</span>}
      </div>
      <CollapsibleContent>
        <div className="grid gap-3 px-[18px] pt-0.5 pb-4">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export interface PolicyGroupProps {
  readonly title: string
  /** One line under the title. */
  readonly description?: ReactNode
  /** Beside the title, such as a count or a preset picker's state. */
  readonly aside?: ReactNode
  /** Before the title, such as an illustration. */
  readonly media?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}

/** One decision of the policies form: a titled card of rows. */
export function PolicyGroup({ title, description, aside, media, children, className }: PolicyGroupProps) {
  return (
    <section
      data-slot="policy-group"
      aria-label={title}
      className={cn("overflow-hidden rounded-lg bg-white shadow-e2", className)}
    >
      <header className="relative flex min-w-0 items-center gap-3 border-b border-g-100 px-[18px] pt-4 pb-3">
        {media}
        <div className="grid gap-0.5">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
          {description === undefined ? null : <p className="text-label text-g-500">{description}</p>}
        </div>
        {/* Over the title's line, so a mark that comes and goes never moves the card's rows. */}
        {aside === undefined ? null : <div className="absolute top-3.5 right-[18px]">{aside}</div>}
      </header>
      {children}
    </section>
  )
}
