// The frame every journal line shares: what leads it, its title, pill and time, then what it says, and the small
// pieces lines are made of (a pill in a tone, the why, what was decided, an automation's name).
import type { AutomationId } from "@bluechip/domain/Ids"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { formatTime } from "@bluechip/ui/lib/format"
import { Link } from "@tanstack/react-router"
import * as DateTime from "effect/DateTime"
import type { ReactNode } from "react"
import { localTimeZone } from "../../../../../../lib/localTime.ts"
import type { TradeMoment } from "../../../../model/journalStory.ts"

const PILL = {
  gain: "positive",
  blue: "pending",
  loss: "negative",
  warn: "attention",
  grey: "neutral"
} as const satisfies Record<string, StatusTone>

export type Tone = keyof typeof PILL

const TEXT: Readonly<Record<Tone, string>> = {
  gain: "text-gain",
  blue: "text-blue",
  loss: "text-loss",
  warn: "text-warn",
  grey: "text-g-600"
}

export const MOMENT_LOOK: Readonly<Record<TradeMoment, { readonly tone: Tone; readonly icon: IconName }>> = {
  filled: { tone: "gain", icon: "check-circle" },
  sent: { tone: "blue", icon: "check-circle" },
  blocked: { tone: "loss", icon: "stop-sign" },
  needsApproval: { tone: "blue", icon: "face-id" },
  waiting: { tone: "warn", icon: "clock" },
  approved: { tone: "blue", icon: "face-id" },
  failed: { tone: "loss", icon: "error" },
  declined: { tone: "grey", icon: "close" },
  expired: { tone: "grey", icon: "hourglass" },
  cancelled: { tone: "grey", icon: "close" }
}

export function Pill({ tone, children }: Readonly<{ tone: Tone; children: ReactNode }>) {
  return <StatusPill tone={PILL[tone]}>{children}</StatusPill>
}

/** The reason behind a line, quieter than what happened. */
export function Why({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="border-l-2 border-g-200 pl-2.5 text-label-sm text-g-600">
      <span className="font-semibold text-g-500">Why</span> {children}
    </p>
  )
}

/** What was decided, with its icon in its tone. */
export function Decided({ icon, tone, children }: Readonly<{ icon: IconName; tone: Tone; children: ReactNode }>) {
  return (
    <span className={cn("flex items-start gap-1.5 text-label-sm font-[550]", TEXT[tone])}>
      <Icon name={icon} size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </span>
  )
}

/** A line's frame: what leads it, its title and pill with the time on the right, then what it says. */
export function Line(
  { lead, title, pill, at, tint, children }: Readonly<{
    lead: ReactNode
    title: ReactNode
    pill?: ReactNode
    at: DateTime.Utc
    tint?: string | false
    children?: ReactNode
  }>
) {
  const date = DateTime.toDateUtc(at)
  return (
    <li
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] gap-3.5 border-b border-g-100 px-5 py-4 last:border-b-0",
        tint
      )}
    >
      {lead}
      <div className="grid min-w-0 gap-1.5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <b className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</b>
            {pill}
          </span>
          <time dateTime={date.toISOString()} className="text-label-sm text-g-500 tabular-nums">
            {formatTime(date, { timeZone: localTimeZone() })}
          </time>
        </div>
        {children}
      </div>
    </li>
  )
}

/** An automation's name, linking to it when the entry says which one it was. */
export function AutomationName({ name, id }: Readonly<{ name: string; id: AutomationId | undefined }>) {
  if (id === undefined) return <>{name}</>
  return (
    <Link to="/automations/$automationId" params={{ automationId: id }} className="hover:underline">
      {name}
    </Link>
  )
}
