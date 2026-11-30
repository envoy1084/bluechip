import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogContent,
  CommandDialogTrigger,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandKey,
  CommandList,
  CommandShortcut
} from "@bluechip/ui/components/command"
import { Kbd } from "@bluechip/ui/components/kbd"
import { toast, Toaster } from "@bluechip/ui/components/toast"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { STOCKS } from "../examples.ts"

interface Entry {
  readonly value: string
  readonly label: string
  readonly icon?: IconName
  readonly symbol?: string
  readonly price?: number
  readonly shortcut?: string
}

const GROUPS: ReadonlyArray<{ readonly value: string; readonly items: ReadonlyArray<Entry> }> = [
  {
    value: "Do",
    items: [
      { value: "new-agent", label: "New agent", icon: "plus", shortcut: "⌘N" },
      { value: "add-cash", label: "Add cash", icon: "cash" },
      { value: "ask", label: "Ask the assistant", icon: "chat" }
    ]
  },
  {
    value: "Stocks",
    items: STOCKS.slice(0, 3).map((stock) => ({
      value: stock.symbol,
      label: stock.name,
      symbol: stock.symbol,
      price: stock.price
    }))
  },
  {
    value: "Safety",
    items: [{ value: "pause", label: "Pause all agents", icon: "pause", shortcut: "⇧⌘P" }]
  }
]

function Palette({ inline = false }: { readonly inline?: boolean }) {
  return (
    <Command items={GROUPS}>
      <CommandInput placeholder="Search or jump to…" aria-label="Search bluechip" hint="esc" />
      <CommandEmpty>
        <Icon name="search" className="mb-1.5 text-g-300" />
        Nothing matches that.
        <span className="text-label text-g-500">Try a stock like NVDA, or ask the assistant.</span>
      </CommandEmpty>
      <CommandList className={inline ? "max-h-[268px]" : ""}>
        {(group: (typeof GROUPS)[number]) => (
          <CommandGroup key={group.value} items={group.items}>
            <CommandGroupLabel>{group.value}</CommandGroupLabel>
            <CommandCollection>
              {(entry: Entry) => (
                <CommandItem key={entry.value} value={entry}>
                  {entry.symbol === undefined ?
                    <Icon name={entry.icon ?? "arrow-right"} /> :
                    <TickerChip symbol={entry.symbol} size="sm" />}
                  <span className="flex-1">{entry.label}</span>
                  {entry.price === undefined ?
                    null :
                    <span className="text-label-sm text-g-500 tabular-nums">{formatMoney(entry.price)}</span>}
                  {entry.shortcut === undefined ? null : <CommandShortcut>{entry.shortcut}</CommandShortcut>}
                </CommandItem>
              )}
            </CommandCollection>
          </CommandGroup>
        )}
      </CommandList>
      <CommandFooter>
        <span>
          <CommandKey>↑</CommandKey>
          <CommandKey>↓</CommandKey>Move
        </span>
        <span>
          <CommandKey>↵</CommandKey>Open
        </span>
      </CommandFooter>
    </Command>
  )
}

export function CommandSection() {
  return (
    <KitSection
      name="Command"
      purpose="Search everything and jump, from anywhere with ⌘K. Not used in the web app yet."
      source="@bluechip/ui/components/command"
      usedIn={[]}
    >
      <InContext className="grid justify-items-center gap-4">
        <div className="w-full max-w-[420px] overflow-hidden rounded-lg shadow-e3">
          <Palette inline />
        </div>
        <CommandDialog>
          <CommandDialogTrigger className="inline-flex h-10 w-[min(100%,300px)] cursor-pointer items-center gap-2.5 rounded-md bg-white pr-2 pl-3 text-body-sm text-g-500 surface-field hover:text-g-700">
            <Icon name="search" />
            <span className="flex-1 text-left">Search bluechip</span>
            <Kbd>⌘K</Kbd>
          </CommandDialogTrigger>
          <CommandDialogContent>
            <Palette />
          </CommandDialogContent>
        </CommandDialog>
      </InContext>
      <UsageNote
        when="A way to jump to any page, stock or agent, and to the few actions everyone needs. It never replaces the visible way in."
        props={[
          ["Command items", "Groups of entries; each group renders its own collection."],
          ["CommandDialog", "The palette in a dialog, opened by its trigger or ⌘K."],
          ["CommandEmpty", "What shows when nothing matches, with what to try."]
        ]}
      />
    </KitSection>
  )
}

export function ToastSection() {
  return (
    <KitSection
      name="Toast"
      purpose="A brief note after an action: it stacks in the corner, expands on hover and pauses while you read it."
      source="@bluechip/ui/components/toast"
      usedIn={["assistant", "portfolio", "security", "shared hooks"]}
    >
      <Toaster />
      <InContext className="flex flex-wrap gap-2.5">
        <Button
          variant="secondary"
          onClick={() => toast.success("Paused 3 agents", { description: "None of them trade until you resume them." })}
        >
          <Icon name="check-circle" size={16} />Done
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            toast.error("We couldn't delete that chat", { description: "Check your connection and try again." })}
        >
          <Icon name="error" size={16} />Didn't work
        </Button>
        <Button variant="secondary" onClick={() => toast.success("iPhone is signed out")}>
          <Icon name="logout" size={16} />Short
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            toast("Chat deleted", { action: { label: "Undo", onClick: () => toast.success("Chat is back") } })}
        >
          <Icon name="refresh" size={16} />With an action
        </Button>
      </InContext>
      <UsageNote
        when="Confirming something you just did that has no place of its own on the screen, or saying it didn't work. Trade results never go here: their outcome stays in place."
        props={[
          ["toast, toast.success, toast.error", "The kind sets the icon; mount one Toaster per app."],
          ["description", "One line more: what follows, or what to do."],
          ["action", "One button, like Undo."]
        ]}
        copy={[
          "Done in the past tense, with the count: “Paused 3 agents”.",
          "A failure says what didn't happen and the next step: “Select it and copy it by hand.”"
        ]}
      />
    </KitSection>
  )
}
