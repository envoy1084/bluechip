// What the assistant remembers about you, on its own page (`MemoryScreen`, `MemoryGroup` and `MemoryRow` in the web):
// the guesses to confirm on top, then what it uses by kind, searchable, to export and to delete.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupButton, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useId, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ConfirmDialog } from "../account-frames/ConfirmDialog.tsx"
import { NIMBUS } from "./examples.ts"

type Kind = "constraint" | "preference" | "goal" | "fact"

interface Memory {
  readonly id: string
  readonly kind: Kind
  readonly text: string
  readonly agent: boolean
  readonly provenance: string
  readonly usage: string | null
  readonly note: string | null
}

const GROUPS: ReadonlyArray<{ readonly kind: Kind; readonly label: string }> = [
  { kind: "constraint", label: "Rules" },
  { kind: "preference", label: "Preferences" },
  { kind: "goal", label: "Goals" },
  { kind: "fact", label: "Facts" }
]

// Examples, worded as `provenance` and `usage` word them.
const TO_CONFIRM: ReadonlyArray<Memory> = [
  {
    id: "m1",
    kind: "constraint",
    text: "Never buy Tesla",
    agent: false,
    provenance: "Inferred on Fri 20 Nov, 10:00, 72% sure",
    usage: null,
    note: "You said you'd rather not own it."
  }
]

const KEPT: ReadonlyArray<Memory> = [
  {
    id: "m2",
    kind: "constraint",
    text: "Keep at least $200 in cash",
    agent: false,
    provenance: "You said it on Wed 18 Nov, 09:12",
    usage: "Used in 3 answers, last 2 h ago",
    note: null
  },
  {
    id: "m3",
    kind: "preference",
    text: "Prefers small buys before earnings",
    agent: true,
    provenance: "You said it on Mon 16 Nov, 14:40",
    usage: "Used in 1 answer, last yesterday",
    note: null
  },
  {
    id: "m4",
    kind: "goal",
    text: "Saving for a house deposit in 2028",
    agent: false,
    provenance: "You said it on Thu 12 Nov, 19:05",
    usage: "Not used in an answer yet",
    note: null
  }
]

function MemoryGroup({ title, count, description, tone = "plain", children }: {
  readonly title: string
  readonly count: number
  readonly description?: string
  readonly tone?: "plain" | "confirm"
  readonly children: ReactNode
}) {
  const heading = useId()
  return (
    <section
      aria-labelledby={heading}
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
        <h2 id={heading} className="flex items-center gap-2 text-[14.5px] font-semibold tracking-[-0.01em]">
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

function MemoryRow({ memory, failing }: { readonly memory: Memory; readonly failing: boolean }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const guess = memory.usage === null

  const answer = (failure: string) => {
    setBusy(true)
    setProblem(null)
    setTimeout(() => {
      setBusy(false)
      if (failing) setProblem(failure)
    }, 700)
  }

  return (
    <li className="group/memory grid gap-2.5 border-b border-g-100 px-5 py-3.5 last:border-b-0">
      <div className={cn("flex items-start justify-between gap-4", guess && "max-sm:flex-col max-sm:gap-2.5")}>
        <div className="grid min-w-0 gap-1.5">
          <p className="text-[14.5px] leading-snug text-ink text-pretty">{memory.text}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label-sm text-g-500">
            {memory.agent ?
              (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 py-0.5 pr-2 pl-0.5 font-semibold text-blue">
                  <AgentAvatar seed={NIMBUS.id} size="sm" className="size-4 rounded-full [&_canvas]:w-3" />
                  {NIMBUS.name}
                </span>
              ) :
              null}
            <span>{memory.provenance}</span>
            {memory.usage === null ? null : <span>{memory.usage}</span>}
          </div>
          {memory.note === null ? null : <span className="text-label-sm text-g-400 italic">{memory.note}</span>}
        </div>

        {guess ?
          (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                loading={busy}
                onClick={() => answer("We couldn't reach bluechip just now. It isn't confirmed yet, so try again.")}
              >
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
                  className="shrink-0 text-g-400 hover:text-loss focus-visible:opacity-100 data-popup-open:opacity-100 sm:opacity-0 sm:group-hover/memory:opacity-100 sm:group-focus-within/memory:opacity-100 sm:[@media(hover:none)]:opacity-100"
                />
              }
              triggerLabel={<Icon name="trash" size={16} />}
              title="Delete this memory?"
              consequence={`“${memory.text}” The assistant stops using it, and the conversation turn it came from ` +
                "is deleted too. This can't be undone."}
              action={{ _tag: "danger", label: "Delete memory" }}
            />
          )}
      </div>
      {problem === null ? null : (
        <Alert variant="destructive">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
    </li>
  )
}

type MemoryState = "ready" | "searchNoMatch" | "empty" | "loading" | "failed" | "confirmFails"

function MemoryPage({ state }: { readonly state: MemoryState }) {
  const [query, setQuery] = useState(state === "searchNoMatch" ? "Apple" : "")
  const [kind, setKind] = useState<Kind | "all">("all")
  const any = state === "ready" || state === "searchNoMatch" || state === "confirmFails"
  const shown = kind === "all" ? GROUPS : GROUPS.filter((group) => group.kind === kind)

  const body = () => {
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
    if (state === "failed") return <LoadProblem what="your memories" onRetry={() => undefined} variant="card" />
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
    if (query.trim() !== "" && state === "searchNoMatch") {
      return (
        <IllustratedEmpty
          illustration="notebook"
          size={110}
          compact
          title={`No memory matches “${query.trim()}”.`}
          action={<Button variant="secondary" size="sm" onClick={() => setQuery("")}>Clear the search</Button>}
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
            { value: "all" as const, label: "All", count: TO_CONFIRM.length + KEPT.length },
            ...GROUPS.filter((group) => KEPT.some((memory) => memory.kind === group.kind)).map((group) => ({
              value: group.kind,
              label: group.label,
              count: KEPT.filter((memory) => memory.kind === group.kind).length
            }))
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
              {TO_CONFIRM.map((memory) => (
                <MemoryRow key={memory.id} memory={memory} failing={state === "confirmFails"} />
              ))}
            </MemoryGroup>
          ) :
          null}
        {shown.map((group) => {
          const memories = KEPT.filter((memory) =>
            memory.kind === group.kind
          )
          return memories.length === 0 ?
            null :
            (
              <MemoryGroup key={group.kind} title={group.label} count={memories.length}>
                {memories.map((memory) => <MemoryRow key={memory.id} memory={memory} failing={false} />)}
              </MemoryGroup>
            )
        })}
      </>
    )
  }

  return (
    <div className="grid gap-4">
      {any ?
        (
          <div className="flex flex-wrap justify-end gap-2">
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
      {any ?
        (
          <InputGroup className="bg-white">
            <Icon name="search" size={16} />
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search memories"
              aria-label="Search memories"
              autoComplete="off"
            />
            {query === "" ? null : (
              <InputGroupButton aria-label="Clear the search" onClick={() => setQuery("")}>
                <Icon name="close" size={14} />
              </InputGroupButton>
            )}
          </InputGroup>
        ) :
        null}
      {body()}
    </div>
  )
}

export function MemorySection() {
  return (
    <KitSection
      name="Memory"
      purpose="What the assistant remembers about you: guesses to confirm, then what it uses, by kind."
      source="@bluechip/ui/bluechip/filter-tabs"
      usedIn={["settings"]}
    >
      <InContext frame="page">
        <StateSwitch
          states={[
            { label: "Memories", render: () => <MemoryPage state="ready" /> },
            { label: "Confirming fails", render: () => <MemoryPage state="confirmFails" /> },
            { label: "No match", render: () => <MemoryPage state="searchNoMatch" /> },
            { label: "Nothing yet", render: () => <MemoryPage state="empty" /> },
            { label: "Loading", render: () => <MemoryPage state="loading" /> },
            { label: "Didn't load", render: () => <MemoryPage state="failed" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="The memory page, from settings"
        copy={[
          "Each memory says where it came from: You said it on, or Inferred on, how sure.",
          "A guess isn't used until you confirm it. Deleting can't be undone."
        ]}
      />
    </KitSection>
  )
}
