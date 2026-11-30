// One instance of a component, switched between its states in place, instead of every state tiled in a row: what a
// screen shows at one moment is one state, so the kit shows one at a time, at its real size.
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { type ReactNode, useState } from "react"

/** A state's name and what the component shows in it. */
export interface KitState {
  readonly label: string
  readonly render: () => ReactNode
}

/**
 * `states` switched in place, the first shown first; each keeps its own frame (wrap them in `InContext`). Every state
 * is laid out in the same cell and only the chosen one is visible, so the section keeps the tallest state's height and
 * nothing below it moves when the state changes.
 */
export function StateSwitch({ states, label = "State" }: {
  readonly states: ReadonlyArray<KitState>
  readonly label?: string | undefined
}) {
  const [current, setCurrent] = useState(states[0]?.label ?? "")
  const shown = states.find((state) => state.label === current)?.label ?? states[0]?.label

  return (
    <div className="grid gap-3">
      {states.length < 2 ? null : (
        <ToggleGroup
          aria-label={label}
          value={[current]}
          onValueChange={(value) => {
            const next = value[0]
            if (next !== undefined) setCurrent(next)
          }}
          size="sm"
          className="max-w-full flex-wrap justify-self-start overflow-visible"
        >
          {states.map((state) => <ToggleGroupItem key={state.label} value={state.label}>{state.label}
          </ToggleGroupItem>)}
        </ToggleGroup>
      )}
      <div className="grid">
        {states.map((state) => {
          const visible = state.label === shown
          return (
            <div
              key={state.label}
              aria-hidden={!visible}
              inert={!visible}
              className={visible ? "[grid-area:1/1]" : "invisible [grid-area:1/1]"}
            >
              {state.render()}
            </div>
          )
        })}
      </div>
    </div>
  )
}
