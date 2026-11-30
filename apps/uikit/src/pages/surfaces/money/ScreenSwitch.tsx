// A screen's states switched in place, at a desktop page's width or a phone's: the Screen section of each Money page.
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { type ReactNode, useState } from "react"
import { InContext } from "../../../kit/Page.tsx"

/** A screen state's name, and the screen in it at a phone's width or not. */
export interface ScreenState {
  readonly label: string
  readonly render: (phone: boolean) => ReactNode
}

function Choice({ label, options, value, onChange }: {
  readonly label: string
  readonly options: ReadonlyArray<string>
  readonly value: string
  readonly onChange: (value: string) => void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      onValueChange={(next) => {
        const chosen = next[0]
        if (chosen !== undefined) onChange(chosen)
      }}
      size="sm"
    >
      {options.map((option) => <ToggleGroupItem key={option} value={option}>{option}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}

/** `states` one at a time, each whole, in the page frame or (with `phone`) the phone frame. */
export function ScreenSwitch({ states, phone = true }: {
  readonly states: ReadonlyArray<ScreenState>
  /** The app is used on phones here, so the phone frame is offered. */
  readonly phone?: boolean
}) {
  const [current, setCurrent] = useState(states[0]?.label ?? "")
  const [frame, setFrame] = useState("Desktop")
  const shown = states.find((state) => state.label === current) ?? states[0]
  const onPhone = phone && frame === "Phone"

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {states.length < 2 ?
          <span /> :
          <Choice label="State" options={states.map((state) => state.label)} value={current} onChange={setCurrent} />}
        {phone ? <Choice label="Frame" options={["Desktop", "Phone"]} value={frame} onChange={setFrame} /> : null}
      </div>
      <InContext frame={onPhone ? "phone" : "page"} className={onPhone ? "overflow-hidden p-0" : undefined}>
        <div key={`${shown?.label}-${frame}`}>{shown?.render(onPhone)}</div>
      </InContext>
    </div>
  )
}
