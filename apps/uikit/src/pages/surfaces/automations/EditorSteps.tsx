// The automation editor's form parts (`features/automations/components/editor/`): ideas to start from, the steps
// (When, Only if, Then) as a recipe, a tile per trigger or action, a row per check, and the folded settings.
import { Button } from "@bluechip/ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bluechip/ui/components/collapsible"
import { RadioCard, RadioCardContent, RadioCardIcon, RadioGroup } from "@bluechip/ui/components/radio-group"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import { STARTERS } from "./examples.ts"

/** Ideas to start from: picking one fills in the steps, which stay yours to change. */
export function StarterPicker() {
  const [picked, setPicked] = useState<string | null>("buyTheDip")
  return (
    <section aria-label="Start from an idea" className="grid gap-3.5 rounded-lg bg-white p-[18px] shadow-e2">
      <div className="grid gap-0.5">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Start from an idea</h2>
        <p className="text-label text-g-500">It fills in the steps below, and you can change anything after.</p>
      </div>
      <div className="@container">
        <RadioGroup
          aria-label="Ideas"
          value={picked}
          onValueChange={(value) => setPicked(String(value))}
          className="grid grid-cols-2 gap-2 @xl:grid-cols-3"
        >
          {STARTERS.map((starter) => (
            <RadioCard
              key={starter.id}
              value={starter.id}
              className="relative min-w-0 flex-col gap-2.5 p-3 [&>span:last-child]:hidden"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[linear-gradient(180deg,#f7f8fa,#eef0f3)] shadow-[inset_0_0_0_1px_rgba(10,11,13,.05)] group-data-checked/radio-card:bg-[linear-gradient(180deg,#eef1ff,#e3e8ff)]"
              >
                <Illustration name={starter.illustration} size={28} label="" />
              </span>
              <span className="grid min-w-0 gap-0.5 pr-4">
                <b className="text-body-sm font-semibold text-ink">{starter.title}</b>
                <span className="text-label-sm leading-snug text-g-500">{starter.summary}</span>
              </span>
              <Icon
                name="check-circle"
                size={16}
                className="absolute top-2.5 right-2.5 text-blue opacity-0 transition-opacity duration-fast ease-brand group-data-checked/radio-card:opacity-100"
              />
            </RadioCard>
          ))}
        </RadioGroup>
      </div>
    </section>
  )
}

/** A step's marker: its number in blue, a warning in red while something in it can't run, or an icon. */
export function StepMarker({ mark, problem }: { readonly mark: number | IconName; readonly problem: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold tabular-nums",
        problem ?
          "bg-loss-wash text-loss shadow-[inset_0_0_0_1px_var(--color-loss-line)]" :
          typeof mark === "number" ?
          "bg-blue text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_1px_2px_rgba(20,50,160,.2)]" :
          "bg-g-100 text-g-600 shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]"
      )}
    >
      {problem ? <Icon name="warning" size={15} /> : typeof mark === "number" ? mark : <Icon name={mark} size={15} />}
    </span>
  )
}

/** The thread between two steps, so the steps read as one recipe. */
export function StepThread() {
  return <span aria-hidden className="ml-[33px] block h-3.5 w-0.5 rounded-full bg-blue-100" />
}

/** One step on its white card: its marker, its name ("When"), the question it answers, then its fields. */
export function EditorSection({ step, title, question, problem = false, aside, children }: {
  readonly step: number
  readonly title: string
  readonly question: string
  readonly problem?: boolean
  readonly aside?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <section aria-label={title} className="rounded-lg bg-white shadow-e2">
      <header className="flex items-center gap-3 px-[18px] pt-4 pb-3.5">
        <StepMarker mark={step} problem={problem} />
        <div className="grid min-w-0 flex-1">
          <span
            className={cn("text-caption font-semibold tracking-[.06em] uppercase", problem ? "text-loss" : "text-blue")}
          >
            {title}
          </span>
          <h3 className="text-[16px] leading-snug font-semibold tracking-[-0.01em]">{question}</h3>
        </div>
        {aside}
      </header>
      <div className="grid gap-4 px-[18px] pt-1 pb-[18px]">{children}</div>
    </section>
  )
}

/** One choice of trigger or action: its icon, title and an example, or why it can't run here. */
export interface EntryOption {
  readonly type: string
  readonly icon: IconName
  readonly title: string
  readonly example: string
  readonly unavailable?: string
}

/** Which trigger or action it is, as tiles; arrow keys move between them. */
export function EntryChoice({ label, entries, initial }: {
  readonly label: string
  readonly entries: ReadonlyArray<EntryOption>
  readonly initial: string
}) {
  const [value, setValue] = useState(initial)
  return (
    <div className="@container">
      <RadioGroup
        aria-label={label}
        value={value}
        onValueChange={(type) => setValue(String(type))}
        className="grid grid-cols-1 gap-2 @sm:grid-cols-2 @2xl:grid-cols-3"
      >
        {entries.map((entry) => (
          <RadioCard
            key={entry.type}
            value={entry.type}
            disabled={entry.unavailable !== undefined}
            className="relative min-w-0 items-center gap-2.5 p-3 pr-7 [&>span:last-child]:hidden"
          >
            <RadioCardIcon className="size-9 bg-g-100 text-g-600 shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)] group-data-checked/radio-card:bg-blue group-data-checked/radio-card:text-white">
              <Icon name={entry.icon} size={17} />
            </RadioCardIcon>
            <RadioCardContent className="flex-1">
              <strong>{entry.title}</strong>
              <span className="line-clamp-2">{entry.unavailable ?? entry.example}</span>
            </RadioCardContent>
            <Icon
              name="check-circle"
              size={16}
              className="absolute top-2.5 right-2.5 text-blue opacity-0 group-data-checked/radio-card:opacity-100"
            />
          </RadioCard>
        ))}
      </RadioGroup>
    </div>
  )
}

/** The picked trigger or action set up under its tiles: what it does, then its fields. */
export function PickedFields(
  { title, summary, children }: { readonly title: string; readonly summary: string; readonly children: ReactNode }
) {
  return (
    <div className="-mx-[18px] grid gap-4 border-t border-g-100 px-[18px] pt-4">
      <p className="flex items-start gap-2 text-label text-g-600">
        <Icon name="info" size={15} className="mt-0.5 shrink-0 text-blue" />
        <span>
          <b className="font-semibold text-ink">{title}.</b> {summary}
        </span>
      </p>
      {children}
    </div>
  )
}

/** One check, read as it will hold: its icon, title and what it says, with Change and Remove. */
export function CheckRow({ icon, title, said, label, children }: {
  readonly icon: IconName
  readonly title: string
  readonly said: string
  readonly label: string
  readonly children?: ReactNode
}) {
  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-md bg-blue-50 text-blue shadow-[inset_0_0_0_1px_var(--color-info-line)]"
        >
          <Icon name={icon} size={17} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5 pt-px">
          <span className="text-[14px] font-semibold text-ink">{title}</span>
          <span className="line-clamp-2 text-label text-g-500">{said}</span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="sm" aria-label={`Change ${label}`}>Change</Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${label}`}>
            <Icon name="close" size={15} />
          </Button>
        </span>
      </div>
      {children === undefined ? null : <div className="sm:pl-12">{children}</div>}
    </div>
  )
}

/** The rest of its settings, folded away with what they come to in words. */
export function SettingsSection({ children }: { readonly children: ReactNode }) {
  return (
    <Collapsible className="overflow-hidden rounded-lg bg-white shadow-e2">
      <CollapsibleTrigger className="group/settings flex w-full cursor-pointer items-center gap-3 px-[18px] py-4 text-left outline-none hover:bg-g-50 focus-visible:bg-g-50">
        <StepMarker mark="settings" problem={false} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-[16px] font-semibold tracking-[-0.01em]">More settings</span>
          <span className="text-label text-g-500">
            Waits 1 day between runs, up to 5 times, only while the market is open.
          </span>
        </span>
        <Icon
          name="chevron-down"
          size={16}
          className="shrink-0 text-g-500 transition-transform duration-base ease-brand group-data-panel-open/settings:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t border-g-100 px-[18px] pt-4 pb-[18px] sm:pl-[62px]">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}
