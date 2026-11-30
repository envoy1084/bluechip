// The memory page as `MemoryScreen` lays it out: what the assistant remembers, the guesses to confirm on top, then by
// kind, searchable, to export and delete.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import { AppScreen } from "../account-frames/AppScreen.tsx"
import { ConfirmDialog } from "../account-frames/ConfirmDialog.tsx"
import { IllustratedEmpty, LoadProblem } from "../account-frames/Empty.tsx"
import { FilterTabs } from "../account-frames/FilterTabs.tsx"
import { NIMBUS } from "./examples.ts"

export type MemoryScreenState = "memories" | "empty" | "noMatch" | "loading" | "failed"

interface MemoryExample {
  readonly text: string
  readonly agent?: typeof NIMBUS
  readonly provenance: string
  readonly usage?: string
  readonly note?: string
}

const TO_CONFIRM: ReadonlyArray<MemoryExample> = [
  {
    text: "You'd rather not hold more than a fifth of your money in chips",
    provenance: "Inferred on Fri 27 Nov, 10:04, 72% sure",
    note: "From your chat about Nvidia before earnings"
  }
]

const RULES: ReadonlyArray<MemoryExample> = [
  { text: "Never buy Tesla", provenance: "You said it on Tue 24 Nov, 09:12", usage: "Used in 3 answers, last 2 h ago" },
  {
    text: "Keep $200 in cash at all times",
    agent: NIMBUS,
    provenance: "You said it on Sat 21 Nov, 16:40",
    usage: "Used in 1 answer, last yesterday"
  }
]

const GOALS: ReadonlyArray<MemoryExample> = [
  {
    text: "Saving for a flat deposit by 2028",
    provenance: "You said it on Wed 18 Nov, 20:15",
    usage: "Not used in an answer yet"
  }
]

/** A titled group of memories on one card; the guesses stand out in amber (`MemoryGroup`). */
function MemoryGroup({ title, count, description, tone = "plain", children }: {
  readonly title: string
  readonly count: number
  readonly description?: string
  readonly tone?: "plain" | "confirm"
  readonly children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-lg bg-white shadow-e2",
        tone === "confirm" && "shadow-[0_0_0_1px_var(--color-warn-line),0_1px_2px_rgba(10,11,13,.04)]"
      )}
    >
      <header
        className={cn(
          "grid gap-0.5 border-b px-5 py-3",
          tone === "confirm" ? "border-warn-line bg-warn-wash" : "border-g-100"
        )}
      >
        <h2 className="flex items-center gap-2 text-[14.5px] font-semibold tracking-[-0.01em]">
          {title}
          <span
            className={cn(
              "rounded-full px-1.5 text-[11.5px] leading-[18px] font-semibold tabular-nums",
              tone === "confirm" ? "bg-white text-warn" : "bg-g-100 text-g-600"
            )}
          >
            {count}
          </span>
        </h2>
        {description === undefined ?
          null :
          <p className={cn("text-label-sm", tone === "confirm" ? "text-warn" : "text-g-500")}>{description}</p>}
      </header>
      <ul>{children}</ul>
    </section>
  )
}

/** One memory: its sentence, the agent it's about, where it came from and how answers used it (`MemoryRow`). */
export function MemoryRow({ memory, guess = false }: { readonly memory: MemoryExample; readonly guess?: boolean }) {
  return (
    <li className="group/memory grid gap-2.5 border-b border-g-100 px-5 py-3.5 last:border-b-0">
      <div className={cn("flex items-start justify-between gap-4", guess && "max-sm:flex-col max-sm:gap-2.5")}>
        <div className="grid min-w-0 gap-1.5">
          <p className="text-[14.5px] leading-snug text-ink text-pretty">{memory.text}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label-sm text-g-500">
            {memory.agent === undefined ?
              null :
              (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 py-0.5 pr-2 pl-0.5 font-semibold text-blue">
                  <AgentAvatar agentId={memory.agent.id} size="sm" className="size-4 rounded-full [&_canvas]:w-3" />
                  {memory.agent.name}
                </span>
              )}
            <span>{memory.provenance}</span>
            {memory.usage === undefined ? null : <span>{memory.usage}</span>}
          </div>
          {memory.note === undefined ? null : <span className="text-label-sm text-g-400 italic">{memory.note}</span>}
        </div>
        {guess ?
          (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button variant="secondary" size="sm">
                <Icon name="check" size={14} />Remember
              </Button>
              <Button variant="ghost" size="sm" aria-label={`Not right: ${memory.text}`}>Not right</Button>
            </div>
          ) :
          (
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete: ${memory.text}`}
                  className="shrink-0 text-g-400 hover:text-loss sm:opacity-0 sm:group-hover/memory:opacity-100 sm:group-focus-within/memory:opacity-100"
                />
              }
              triggerLabel={<Icon name="trash" size={16} />}
              title="Delete this memory?"
              consequence={`“${memory.text}” The assistant stops using it, and the conversation turn it came from is deleted too. This can't be undone.`}
              action={{ _tag: "danger", label: "Delete memory" }}
            />
          )}
      </div>
    </li>
  )
}

function MemoryBody({ state }: { readonly state: MemoryScreenState }) {
  const [kind, setKind] = useState("all")

  if (state === "loading") {
    return (
      <div aria-busy className="overflow-hidden rounded-lg bg-white shadow-e2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="grid gap-2 border-b border-g-100 px-5 py-4 last:border-b-0">
            <SkeletonBlock className="h-4 w-3/5" />
            <SkeletonBlock className="h-3 w-2/5" />
          </div>
        ))}
      </div>
    )
  }
  if (state === "failed") return <LoadProblem what="your memories" variant="card" />
  if (state === "empty") {
    return (
      <IllustratedEmpty
        illustration="notebook"
        size={110}
        compact
        title="Nothing remembered yet"
        action={
          <Button variant="secondary" size="sm">
            <Icon name="chat" size={14} />Talk to the assistant
          </Button>
        }
      >
        Tell the assistant what matters to you, like “I never want to own Tesla”, and it remembers.
      </IllustratedEmpty>
    )
  }
  if (state === "noMatch") {
    return (
      <IllustratedEmpty
        illustration="notebook"
        size={110}
        compact
        title="No memory matches “bonds”."
        action={<Button variant="secondary" size="sm">Clear the search</Button>}
      >
        Try other words: the search looks for what a memory says and what it means.
      </IllustratedEmpty>
    )
  }

  return (
    <>
      <FilterTabs
        label="Kind"
        value={kind}
        onChange={setKind}
        options={[
          { value: "all", label: "All", count: 4 },
          { value: "constraint", label: "Rules", count: RULES.length },
          { value: "goal", label: "Goals", count: GOALS.length }
        ]}
      />
      {kind === "all" ?
        (
          <MemoryGroup
            title="To confirm"
            count={TO_CONFIRM.length}
            tone="confirm"
            description="The assistant guessed these from your conversations. It doesn't use them until you confirm them."
          >
            {TO_CONFIRM.map((memory) => <MemoryRow key={memory.text} memory={memory} guess />)}
          </MemoryGroup>
        ) :
        null}
      {kind === "goal" ? null : (
        <MemoryGroup title="Rules" count={RULES.length}>
          {RULES.map((memory) => <MemoryRow key={memory.text} memory={memory} />)}
        </MemoryGroup>
      )}
      {kind === "constraint" ? null : (
        <MemoryGroup title="Goals" count={GOALS.length}>
          {GOALS.map((memory) => <MemoryRow key={memory.text} memory={memory} />)}
        </MemoryGroup>
      )}
    </>
  )
}

/** The memory page in one of its states. */
export function MemoryScreenExample({ state }: { readonly state: MemoryScreenState }) {
  const any = state === "memories" || state === "noMatch"

  return (
    <AppScreen title="Memory" sub="What the assistant knows about you">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <p className="max-w-[54ch] text-[13.5px] leading-relaxed text-g-600">
          The assistant uses these to answer you. It keeps what you tell it, and asks before keeping what it infers.
          Deleting one also deletes the conversation turn it came from.
        </p>
        {any ?
          (
            <div className="flex flex-wrap items-start gap-2">
              <Button variant="secondary" size="sm">
                <Icon name="download" size={14} />Export
              </Button>
              <ConfirmDialog
                trigger={<Button variant="danger" size="sm" />}
                triggerLabel={
                  <>
                    <Icon name="trash" size={14} />Delete everything
                  </>
                }
                title="Delete everything bluechip remembers?"
                consequence="It forgets every preference, rule, goal and fact, and stops recalling your earlier conversations. Your conversations, agents and money stay as they are."
                keepLabel="Keep them"
                action={{ _tag: "danger", label: "Delete everything" }}
              />
            </div>
          ) :
          null}
      </div>
      {any ?
        (
          <InputGroup className="bg-white">
            <Icon name="search" size={16} />
            <InputGroupInput
              type="search"
              defaultValue={state === "noMatch" ? "bonds" : ""}
              placeholder="Search memories"
              aria-label="Search memories"
              autoComplete="off"
            />
          </InputGroup>
        ) :
        null}
      <MemoryBody state={state} />
    </AppScreen>
  )
}
