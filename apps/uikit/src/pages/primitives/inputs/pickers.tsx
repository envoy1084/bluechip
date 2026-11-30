import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList
} from "@bluechip/ui/components/combobox"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useId, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { type ExampleStock, STOCKS } from "../examples.ts"

const PERIODS = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" }
]

const SORTS = [
  { value: "recent", label: "Most recent" },
  { value: "name", label: "Name" },
  { value: "spent", label: "Spent today" }
]

export function SelectSection() {
  const [period, setPeriod] = useState("month")

  return (
    <KitSection
      name="Select"
      purpose="One value from a list that opens on press. Type a letter to jump to it."
      source="@bluechip/ui/components/select"
      usedIn={["activity", "agents", "assistant", "audit", "automations", "shared fields"]}
    >
      <InContext className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-title-3 font-semibold">Activity</span>
        <Select items={PERIODS} value={period} onValueChange={(value) => value !== null && setPeriod(value)}>
          <SelectTrigger size="sm" aria-label="Period" className="w-[160px] bg-white">
            <span className="flex items-center gap-1.5">
              <Icon name="calendar" size={14} className="text-g-500" />
              <SelectValue />
            </span>
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </InContext>
      <StateSwitch
        states={[
          {
            label: "Toolbar",
            render: () => (
              <InContext>
                <Select items={SORTS} defaultValue="recent">
                  <SelectTrigger size="sm" aria-label="Sort by" className="w-[168px] bg-white">
                    <span className="flex items-center gap-1.5">
                      <Icon name="sort" size={14} className="text-g-500" />
                      <SelectValue />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {SORTS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </InContext>
            )
          },
          {
            label: "Groups",
            render: () => (
              <InContext frame="sheet">
                <Select<string> defaultValue="NVDA">
                  <SelectTrigger aria-label="Stock">
                    <SelectValue>
                      {(value: string | null) => {
                        const stock = STOCKS.find((s) => s.symbol === value)
                        return stock === undefined ?
                          <span className="text-g-400">Pick a stock</span> :
                          (
                            <>
                              <TickerChip symbol={stock.symbol} size="sm" />
                              {stock.name}
                            </>
                          )
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectGroupLabel>You own</SelectGroupLabel>
                      {STOCKS.slice(0, 3).map((stock) => <StockItem key={stock.symbol} stock={stock} />)}
                    </SelectGroup>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectGroupLabel>Every other stock</SelectGroupLabel>
                      {STOCKS.slice(3).map((stock) => <StockItem key={stock.symbol} stock={stock} />)}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </InContext>
            )
          },
          {
            label: "Disabled",
            render: () => (
              <InContext>
                <Select items={SORTS} defaultValue="recent" disabled>
                  <SelectTrigger size="sm" aria-label="Sort by" className="w-[168px] bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SORTS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Picking one of more options than fit side by side: a period, a sort, an agent, a time zone of a short list. Up to seven short ones read better as a toggle group."
        props={[
          ["items", "The options with their labels, so the trigger shows the label of the value."],
          ["SelectTrigger size", "sm in toolbars (with a leading icon), md in forms."],
          ["SelectGroup, SelectSeparator", "Group long lists under a label."]
        ]}
        copy={[
          "Options in sentence case (“Most recent”, “This month”). A trigger with no visible label has an aria-label."
        ]}
      />
    </KitSection>
  )
}

function StockItem({ stock }: { readonly stock: ExampleStock }) {
  return (
    <SelectItem value={stock.symbol}>
      <TickerChip symbol={stock.symbol} size="sm" />
      <span>{stock.name}</span>
      <span className="ml-auto pl-2 text-label-sm font-normal text-g-500 tabular-nums">{formatMoney(stock.price)}</span>
    </SelectItem>
  )
}

const ZONES = [
  "Europe/London",
  "Europe/Berlin",
  "Europe/Lisbon",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Australia/Sydney",
  "America/Toronto",
  "America/Mexico_City",
  "Africa/Lagos"
]
const zoneLabel = (zone: string) => zone.split("/")[1]?.replaceAll("_", " ") ?? zone

export function ComboboxSection() {
  const id = useId()
  const [zone, setZone] = useState("Europe/London")

  return (
    <KitSection
      name="Combobox"
      purpose="Search a long list as you type, then pick: the time zone of every city. Arrows, Enter and Esc work as you'd expect."
      source="@bluechip/ui/components/combobox"
      usedIn={["shared fields"]}
    >
      <InContext frame="sheet">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span id={id} className="text-[13.5px] font-medium text-g-700">Your time zone</span>
          <Combobox
            items={ZONES}
            value={zone}
            itemToStringLabel={zoneLabel}
            onValueChange={(picked: string | null) => picked !== null && setZone(picked)}
          >
            <ComboboxInput aria-labelledby={id} placeholder="Search by city" className="w-56" />
            <ComboboxContent>
              <ComboboxEmpty>No city matches that.</ComboboxEmpty>
              <ComboboxList>
                {(option: string) => (
                  <ComboboxItem key={option} value={option}>
                    {zoneLabel(option)}
                    <span className="ml-auto text-label-sm text-g-500">{option.split("/")[0]}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
      </InContext>
      <UsageNote
        when="A list too long to scan, where you know what you're looking for. Short lists are a Select."
        props={[
          ["items, itemToStringLabel", "The options and how each reads in the input."],
          ["ComboboxEmpty", "What shows when nothing matches."]
        ]}
        copy={["The empty line says nothing matched in words: “No city matches that.”"]}
      />
    </KitSection>
  )
}
