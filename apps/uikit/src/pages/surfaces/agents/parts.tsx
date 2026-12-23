// The web app's row parts the agent pages use (`components/WhoChip.tsx`, `TradeRow`), drawn here because they read
// the web app's wording maps.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"

/** Where a request came from, as `WhoChip` says it. */
export type Source = "owner" | "assistant" | "automation" | "channel" | "mcp"

const SOURCE: Readonly<Record<Source, { readonly label: string; readonly icon: IconName }>> = {
  owner: { label: "You", icon: "user" },
  assistant: { label: "Assistant", icon: "chat" },
  automation: { label: "Automation", icon: "zap" },
  channel: { label: "Telegram", icon: "send" },
  mcp: { label: "An app", icon: "link" }
}

const CHIP =
  "inline-flex h-[18px] w-fit shrink-0 items-center gap-1 rounded-full bg-g-100 px-1.5 text-caption-sm font-medium whitespace-nowrap text-g-700"

/** Who asked: an agent with its butterfly, anyone else with an icon; `children` names it more precisely. */
export function WhoChip({ source, agent, children }: {
  readonly source?: Source
  readonly agent?: { readonly id: string; readonly name: string }
  readonly children?: ReactNode
}) {
  if (agent !== undefined) {
    return (
      <span className={cn(CHIP, "pl-0.5")}>
        <AgentAvatar seed={agent.id} size="sm" className="size-[18px] rounded-full [&_canvas]:w-3" />
        {children ?? agent.name}
      </span>
    )
  }
  const { label, icon } = SOURCE[source ?? "owner"]
  return (
    <span className={CHIP}>
      <Icon name={icon} size={12} />
      {children ?? label}
    </span>
  )
}

/** A status in its words and tone, as the app's maps give them. */
export interface StatusWords {
  readonly label: string
  readonly tone: StatusTone
}

const ROW_TONES = {
  plain: null,
  attention: "bg-[linear-gradient(180deg,#f8f9ff,#f3f5ff)]",
  failed: "bg-[linear-gradient(180deg,#fff8f6,#fff3ef)]"
} as const

/** One trade (or line of a story) in a list: what leads it, what happened with its pill, the time, then its lines. */
export function TradeRow({ lead, title, status, time, tone = "plain", children }: {
  readonly lead: ReactNode
  readonly title: ReactNode
  readonly status?: StatusWords | ReactNode
  readonly time: string
  readonly tone?: keyof typeof ROW_TONES
  readonly children?: ReactNode
}) {
  return (
    <li className={cn("border-b border-g-100 last:border-b-0", ROW_TONES[tone])}>
      <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-3.5 px-5 py-4 text-left">
        {lead}
        <span className="grid min-w-0 gap-1.5">
          {/* The time keeps the top right corner on a phone too; the title and its pill wrap beside it. */}
          <span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <b className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</b>
              {isWords(status) ? <StatusPill tone={status.tone}>{status.label}</StatusPill> : status}
            </span>
            <time className="text-label-sm text-g-500 tabular-nums">{time}</time>
          </span>
          {children}
        </span>
      </div>
    </li>
  )
}

const isWords = (status: unknown): status is StatusWords =>
  typeof status === "object" && status !== null && "label" in status && "tone" in status

/** A day's heading over its rows in a list card: "Today", "Yesterday", "Mon 24 Nov". */
export function DayHeading({ children }: { readonly children: ReactNode }) {
  return (
    <h4 className="border-b border-g-100 bg-g-50/70 px-5 py-2 text-caption font-semibold tracking-[0.02em] text-g-500 uppercase">
      {children}
    </h4>
  )
}

/** The reason behind a line, quieter than what happened. */
export function Why({ children }: { readonly children: ReactNode }) {
  return (
    <p className="border-l-2 border-g-200 pl-2.5 text-label-sm text-g-600">
      <span className="font-semibold text-g-500">Why</span> {children}
    </p>
  )
}

/** What its rules decided, with its icon in its tone (`DecisionLine`). */
export function Decided({ icon, tone, children }: {
  readonly icon: IconName
  readonly tone: "gain" | "blue" | "loss" | "warn" | "grey"
  readonly children: ReactNode
}) {
  const color = { gain: "text-gain", blue: "text-blue", loss: "text-loss", warn: "text-warn", grey: "text-g-600" }[tone]
  return (
    <span className={cn("flex items-start gap-1.5 text-label-sm font-[550]", color)}>
      <Icon name={icon} size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </span>
  )
}
