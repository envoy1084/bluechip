// The web app's shared row parts the agent pages use (`components/WhoChip.tsx`, `IllustrationTile`, `FilterTabs`,
// `TradeRow`), built from `@bluechip/ui` as the app builds them.
import { AgentAvatar, agentAvatarVariants } from "@bluechip/ui/bluechip/agent-avatar"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Tabs, TabsCount, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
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
  "inline-flex h-[22px] w-fit shrink-0 items-center gap-1 rounded-full bg-g-100 px-2 text-caption font-medium whitespace-nowrap text-g-700"

/** Who asked: an agent with its butterfly, anyone else with an icon; `children` names it more precisely. */
export function WhoChip({ source, agent, children }: {
  readonly source?: Source
  readonly agent?: { readonly id: string; readonly name: string }
  readonly children?: ReactNode
}) {
  if (agent !== undefined) {
    return (
      <span className={cn(CHIP, "pl-0.5")}>
        <AgentAvatar agentId={agent.id} size="sm" className="size-[18px] rounded-full [&_canvas]:w-3" />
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

/** A small pixel illustration on an agent's raised tile, leading a row the way a stock's chip does. */
export function IllustrationTile({ name }: { readonly name: IllustrationName }) {
  return (
    <span aria-hidden className={cn(agentAvatarVariants({ size: "md" }), "mt-0.5 self-start")}>
      <Illustration name={name} size={22} label="" />
    </span>
  )
}

/** One choice of a filter bar, with how many it shows. */
export interface FilterOption {
  readonly value: string
  readonly label: string
  readonly count?: number
  readonly warn?: boolean
}

/** The one filter bar: segmented tabs, each with its count (hidden at zero). */
export function FilterBar({ label, value, options, onChange }: {
  readonly label: string
  readonly value: string
  readonly options: ReadonlyArray<FilterOption>
  readonly onChange: (value: string) => void
}) {
  return (
    <Tabs variant="segmented" value={value} onValueChange={(next) => onChange(String(next))} className="w-auto">
      <TabsList
        aria-label={label}
        className="max-w-full [&_[role=tab]]:h-[30px] [&_[role=tab]]:gap-1.5 [&_[role=tab]]:px-3 [&_[role=tab]]:text-label-sm"
      >
        {options.map((option) => (
          <TabsTab key={option.value} value={option.value}>
            {option.label}
            {option.count === undefined || option.count === 0 ?
              null :
              <TabsCount className={option.warn === true ? "bg-warn-wash text-warn" : ""}>{option.count}</TabsCount>}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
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
          <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <span className="flex flex-wrap items-center gap-2">
              <b className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</b>
              {isWords(status) ? <StatusPill tone={status.tone}>{status.label}</StatusPill> : status}
            </span>
            <span className="text-label-sm text-g-500 tabular-nums">{time}</span>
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

/** What a policy decided, with its icon in its tone (`DecisionLine`). */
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
