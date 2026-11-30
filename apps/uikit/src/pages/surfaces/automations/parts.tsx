// The automation feature's shared pieces (`features/automations/components/TriggerArt.tsx`, `RunStrip.tsx`,
// `AutomationSentence.tsx`, `detail/SettingsChips.tsx`, the standing pill), built from `@bluechip/ui`.
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import {
  type RunResult,
  type SentencePart,
  STANDING,
  type Standing,
  TRIGGER_ART,
  type TriggerType
} from "./examples.ts"

const WASH = "bg-[linear-gradient(180deg,#f8f9fb,#eef0f3)]"

/** What starts an automation, as its illustration on a tile: pixel art for lists, a drifting halftone for its page. */
export function TriggerArt({ type, size = "md", dimmed = false, className }: {
  readonly type: TriggerType
  readonly size?: "md" | "hero"
  readonly dimmed?: boolean
  readonly className?: string
}) {
  if (size === "hero") {
    return (
      <div
        aria-hidden
        className={cn(
          "grid size-[176px] shrink-0 place-items-center rounded-[22px] shadow-[inset_0_0_0_1px_rgba(10,11,13,.05)] max-sm:size-[112px] max-sm:rounded-[18px]",
          WASH,
          dimmed && "grayscale-[.85]",
          className
        )}
      >
        <Illustration
          name={TRIGGER_ART[type]}
          variant="halftone"
          size={160}
          animate={!dimmed}
          label=""
          className="max-sm:!w-[100px]"
        />
      </div>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-[13px] shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.06)] max-sm:size-10 max-sm:rounded-[11px]",
        WASH,
        dimmed && "opacity-70 grayscale-[.85]",
        className
      )}
    >
      <Illustration name={TRIGGER_ART[type]} size={40} label="" className="max-sm:!w-8" />
    </span>
  )
}

/** Each run result's mark, on the strip and the results bar. */
export const RESULT_MARK: Readonly<Record<RunResult, string>> = {
  traded: "bg-gain",
  partlyTraded: "bg-[linear-gradient(90deg,var(--color-gain)_50%,var(--color-loss)_50%)]",
  blocked: "bg-loss",
  notTraded: "bg-g-200",
  working: "bg-blue-100",
  asked: "bg-blue",
  notified: "bg-g-400",
  skipped: "bg-g-200",
  failed: "bg-[#f5b400]"
}

const SLOTS = ["1", "2", "3", "4", "5", "6", "7", "8"]

/** The latest runs (newest first) as a row of marks, oldest on the left and the newest tallest. */
export function RunStrip({ runs }: { readonly runs: ReadonlyArray<RunResult> }) {
  const shown = runs.slice(0, SLOTS.length).toReversed()
  const empty = SLOTS.length - shown.length

  return (
    <span className="flex h-4 items-end gap-[3px]">
      <span className="sr-only">Its last {shown.length} runs</span>
      {SLOTS.map((slot, place) => {
        const run = shown[place - empty]
        if (run === undefined) return <i key={slot} aria-hidden className="h-1.5 w-[5px] rounded-full bg-g-100" />
        return (
          <i
            key={slot}
            aria-hidden
            className={cn("w-[5px] rounded-full", place === SLOTS.length - 1 ? "h-4" : "h-2.5", RESULT_MARK[run])}
          />
        )
      })}
    </span>
  )
}

/** A sentence of an automation, each stock behind its chip the first time, each amount in bold. */
export function AutomationSentence({ parts, className }: {
  readonly parts: ReadonlyArray<SentencePart>
  readonly className?: string
}) {
  const chipped = new Set<string>()
  return (
    <span className={cn("text-pretty", className)}>
      {parts.map((part, index) => {
        const key = `${index}`
        if (typeof part === "string") return <span key={key}>{part}</span>
        if ("amount" in part) return <b key={key} className="font-semibold text-ink tabular-nums">{part.amount}</b>
        if (chipped.has(part.stock)) return <b key={key} className="font-semibold text-ink">{part.name}</b>
        chipped.add(part.stock)
        return (
          <span key={key} className="whitespace-nowrap">
            <TickerChip aria-hidden symbol={part.stock} size="sm" className="mr-1 ml-px align-[0.12em]" />
            <b className="font-semibold text-ink">{part.name}</b>
          </span>
        )
      })}
    </span>
  )
}

/** Where an automation stands, as a pill. */
export function StandingPill({ standing }: { readonly standing: Standing }) {
  return <StatusPill tone={STANDING[standing].tone}>{STANDING[standing].label}</StatusPill>
}

/** An automation's settings as chips, each with its icon. */
export const SETTINGS: ReadonlyArray<{ readonly icon: IconName; readonly text: string }> = [
  { icon: "timer", text: "Waits 1 day between runs" },
  { icon: "refresh", text: "Up to 5 times" },
  { icon: "calendar-check", text: "Until 31 Mar" },
  { icon: "moon", text: "Quiet 22:00 to 07:00" },
  { icon: "sun", text: "Only while the market is open" }
]

export function SettingsChips(
  { chips = SETTINGS }: { readonly chips?: ReadonlyArray<{ readonly icon: IconName; readonly text: string }> }
) {
  return (
    <ul aria-label="Settings" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <li
          key={chip.text}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-label-sm text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)]"
        >
          <Icon name={chip.icon} size={13} className="text-blue" />
          {chip.text}
        </li>
      ))}
    </ul>
  )
}
