import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Checkbox } from "@bluechip/ui/components/checkbox"
import { Label } from "@bluechip/ui/components/label"
import { Slider } from "@bluechip/ui/components/slider"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { STOCKS } from "../examples.ts"

const PICKS = STOCKS.slice(0, 4)

export function CheckboxSection() {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(["NVDA", "AAPL"]))
  const all = picked.size === PICKS.length

  return (
    <KitSection
      name="Checkbox"
      purpose="Turns an option on or off in a list you save together; a parent shows a dash when only some are on. Not used in the web app yet: its lists pick stocks with ticker toggles."
      source="@bluechip/ui/components/checkbox"
      usedIn={[]}
    >
      <InContext frame="sheet">
        <div className="grid gap-2.5">
          <Label>
            <Checkbox
              checked={all}
              indeterminate={picked.size > 0 && !all}
              onCheckedChange={(checked) => setPicked(new Set(checked ? PICKS.map((stock) => stock.symbol) : []))}
            />
            Stocks it can trade
          </Label>
          <div className="ml-2 grid gap-2.5 border-l border-g-200 pl-7">
            {PICKS.map((stock) => (
              <Label key={stock.symbol}>
                <Checkbox
                  checked={picked.has(stock.symbol)}
                  onCheckedChange={(checked) =>
                    setPicked((current) => {
                      const next = new Set(current)
                      if (checked) next.add(stock.symbol)
                      else next.delete(stock.symbol)
                      return next
                    })}
                />
                <TickerChip symbol={stock.symbol} size="sm" />
                {stock.name}
              </Label>
            ))}
          </div>
        </div>
      </InContext>
      <StateSwitch
        states={[
          { label: "Off", render: () => <CheckState /> },
          { label: "On", render: () => <CheckState checked /> },
          { label: "Some", render: () => <CheckState indeterminate /> },
          { label: "Error", render: () => <CheckState invalid /> },
          { label: "Disabled", render: () => <CheckState disabled /> }
        ]}
      />
      <UsageNote
        when="Several independent options saved with the form, or agreeing to something before you go on."
        props={[["checked / indeterminate", "On, off, or some of its children on."], ["aria-invalid", "Red edge."]]}
      />
    </KitSection>
  )
}

function CheckState(
  { checked = false, indeterminate = false, invalid = false, disabled = false }: {
    readonly checked?: boolean
    readonly indeterminate?: boolean
    readonly invalid?: boolean
    readonly disabled?: boolean
  }
) {
  return (
    <InContext frame="sheet">
      <Label className="items-start">
        <Checkbox
          checked={checked}
          indeterminate={indeterminate}
          disabled={disabled}
          className="mt-px"
          {...(invalid ? { "aria-invalid": true } : {})}
        />
        I understand prices can go down as well as up.
      </Label>
    </InContext>
  )
}

export function SliderSection() {
  const [amount, setAmount] = useState<number | ReadonlyArray<number>>(100)
  const shown = typeof amount === "number" ? amount : amount[0] ?? 0

  return (
    <KitSection
      name="Slider"
      purpose="Sets a number by dragging, with the arrow keys stepping it. The web app's number fields put one under their value."
      source="@bluechip/ui/components/slider"
      usedIn={["shared fields"]}
    >
      <InContext frame="sheet">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13.5px] font-medium text-g-700">Largest trade</span>
            <output className="text-body-sm font-semibold tabular-nums">{formatMoney(shown)}</output>
          </div>
          <Slider
            min={10}
            max={500}
            step={10}
            value={amount}
            onValueChange={setAmount}
            thumbLabels={["Largest trade"]}
            format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }}
            showValues={false}
            showScale={false}
          />
          <span className="text-label-sm text-g-500">Over this, it asks you first.</span>
        </div>
      </InContext>
      <StateSwitch
        states={[
          {
            label: "With scale",
            render: () => (
              <InContext frame="sheet">
                <Slider
                  defaultValue={25}
                  max={50}
                  step={5}
                  thumbLabels={["Max in one stock"]}
                  format={{ style: "unit", unit: "percent" }}
                />
              </InContext>
            )
          },
          {
            label: "Range",
            render: () => (
              <InContext frame="sheet">
                <Slider
                  defaultValue={[5, 20]}
                  max={50}
                  thumbLabels={["Least cash", "Most cash"]}
                  format={{ style: "unit", unit: "percent" }}
                />
              </InContext>
            )
          },
          {
            label: "Disabled",
            render: () => (
              <InContext frame="sheet">
                <Slider
                  defaultValue={25}
                  max={50}
                  disabled
                  thumbLabels={["Max in one stock"]}
                  format={{ style: "unit", unit: "percent" }}
                />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="A number in a known range where roughly is fine. Exact money is typed: the number fields pair it with a custom amount toggle."
        props={[
          ["thumbLabels", "A name per thumb, for screen readers. Required."],
          ["format", "Intl options for the values and scale."],
          ["showValues, showScale", "Hide them when the field shows the value itself."]
        ]}
      />
    </KitSection>
  )
}
