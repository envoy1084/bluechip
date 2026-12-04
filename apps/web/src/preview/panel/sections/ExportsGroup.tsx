// The panel's exports group, on the Plan tab: an export in each state the exports page shows, or none at all. The
// month's limit is in the Limits group above it.
import { addExport, clearExports, type ExportState } from "../actions/plan.ts"
import { Act, Group, usePreview } from "../controls.tsx"

const STATES: ReadonlyArray<{ readonly value: ExportState; readonly label: string }> = [
  { value: "building", label: "Being built" },
  { value: "ready", label: "Ready" },
  { value: "failed", label: "Failed" },
  { value: "expired", label: "Link ran out" }
]

export function ExportsGroup() {
  const store = usePreview()
  const count = store.world.plan.exports.length

  return (
    <Group
      title="Exports"
      hint={`${count} on Settings, Exports. One being built is ready a few seconds later.`}
    >
      <div className="flex flex-wrap gap-2">
        {STATES.map((state) => (
          <Act key={state.value} onClick={() => store.act(addExport(state.value))}>{state.label}</Act>
        ))}
        <Act tone="danger" onClick={() => store.act(clearExports())}>None</Act>
      </div>
    </Group>
  )
}
