// The policy editors' fields (`apps/web/src/components/fields/NumberField.tsx`, `ChoiceField.tsx`, `StockField.tsx`,
// `FieldHelp.tsx`): a number typed or dragged, one of a few choices said in words, the stocks it may trade.
import { TickerToggle } from "@bluechip/ui/bluechip/ticker-chip"
import { InputGroup, InputGroupInput, InputGroupText } from "@bluechip/ui/components/input-group"
import { Slider } from "@bluechip/ui/components/slider"
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bluechip/ui/components/tooltip"
import { Icon } from "@bluechip/ui/icons/icon"
import { useId, useState } from "react"
import { STOCKS } from "./examples.ts"

/** A field's explanation behind an (i) beside its label. */
function FieldHelp({ label, help }: { readonly label: string; readonly help: string | undefined }) {
  if (help === undefined) return null
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`About ${label.toLowerCase()}: ${help}`}
        className="cursor-help text-g-400 hover:text-g-600"
      >
        <Icon name="info" size={14} />
      </TooltipTrigger>
      <TooltipContent className="max-w-[260px]">{help}</TooltipContent>
    </Tooltip>
  )
}

const SLIDER_FORMAT: Readonly<Record<"dollars" | "percent" | "count", Intl.NumberFormatOptions>> = {
  dollars: { style: "currency", currency: "USD", maximumFractionDigits: 0 },
  percent: { style: "unit", unit: "percent" },
  count: {}
}

/** A number, typed or dragged, in the units people think in; a problem shows under it. */
export function NumberField({ label, help, initial, max, step, unit, problem }: {
  readonly label: string
  readonly help?: string
  readonly initial: number
  readonly max: number
  readonly step: number
  readonly unit: "dollars" | "percent" | "count"
  readonly problem?: string
}) {
  const id = useId()
  const [value, setValue] = useState(initial)

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5">
          <label htmlFor={id} className="text-[13.5px] font-medium text-g-700">{label}</label>
          <FieldHelp label={label} help={help} />
        </span>
        <InputGroup size="sm" className="w-[92px] shrink-0 font-semibold">
          {unit === "dollars" && <InputGroupText>$</InputGroupText>}
          <InputGroupInput
            id={id}
            inputMode={unit === "count" ? "numeric" : "decimal"}
            className="text-right tabular-nums"
            value={String(value)}
            aria-invalid={problem === undefined ? undefined : true}
            onChange={(event) => {
              const typed = Number(event.currentTarget.value.replace(/[^\d.]/g, ""))
              if (Number.isFinite(typed)) setValue(typed)
            }}
          />
          {unit === "percent" && <InputGroupText>%</InputGroupText>}
        </InputGroup>
      </div>
      <Slider
        min={0}
        max={max}
        step={step}
        value={Math.min(max, value)}
        onValueChange={(next) => setValue(typeof next === "number" ? next : next[0] ?? 0)}
        thumbLabels={[label]}
        format={SLIDER_FORMAT[unit]}
        showValues={false}
        showScale={false}
      />
      {problem === undefined ? null : <p className="text-label-sm font-medium text-loss">{problem}</p>}
    </div>
  )
}

/** One of a few settings, each said in words, with what the picked one means behind its (i). */
export function ChoiceField<A extends string>({ label, options, initial }: {
  readonly label: string
  readonly options: ReadonlyArray<{ readonly value: A; readonly label: string; readonly help: string }>
  readonly initial: A
}) {
  const [value, setValue] = useState<A>(initial)
  const help = options.find((option) => option.value === value)?.help

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="text-[13.5px] font-medium text-g-700">{label}</span>
          <FieldHelp label={label} help={help} />
        </span>
        <ToggleGroup
          size="sm"
          aria-label={label}
          value={[value]}
          onValueChange={(values) => {
            const picked = options.find((option) => option.value === values[0])
            if (picked !== undefined) setValue(picked.value)
          }}
          className="flex-wrap"
        >
          {options.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value}>{option.label}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}

/** The stocks it may trade, each a toggle; a problem shows under them. */
export function StockField(
  { initial, problem }: { readonly initial: ReadonlyArray<string>; readonly problem?: string }
) {
  const id = useId()
  const [picked, setPicked] = useState<ReadonlyArray<string>>(initial)

  return (
    <div className="grid gap-1.5">
      <span id={id} className="text-[13.5px] font-medium text-g-700">Stocks</span>
      <fieldset aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {STOCKS.map((stock) => (
          <TickerToggle
            key={stock.symbol}
            symbol={stock.symbol}
            name={stock.name}
            pressed={picked.includes(stock.symbol)}
            onPressedChange={(pressed) =>
              setPicked((now) => pressed ? [...now, stock.symbol] : now.filter((symbol) => symbol !== stock.symbol))}
          />
        ))}
      </fieldset>
      {problem === undefined ? null : <p className="text-label-sm font-medium text-loss">{problem}</p>}
    </div>
  )
}
