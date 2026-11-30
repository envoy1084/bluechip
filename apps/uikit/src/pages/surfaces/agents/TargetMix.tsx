// A rebalancer's target mix: one strip of the stocks' own colors with cash in grey, then each part and its share.
import { AllocationBar, allocationColor, type AllocationPart } from "@bluechip/ui/bluechip/allocation-bar"

/** The example rebalancer's target mix. */
const KEEL_MIX: ReadonlyArray<AllocationPart> = [
  { id: "NVDA", label: "Nvidia", percent: 30 },
  { id: "AAPL", label: "Apple", percent: 30 },
  { id: "TSLA", label: "Tesla", percent: 30 },
  { id: "cash", label: "Cash", percent: 10 }
]

/** The mix as a bar over its legend. */
export function TargetMix({ parts = KEEL_MIX }: { readonly parts?: ReadonlyArray<AllocationPart> }) {
  return (
    <div className="grid gap-2.5 rounded-[12px] px-3 py-3 surface-well">
      <span className="text-label-sm font-semibold text-g-700">Target mix</span>
      <AllocationBar label="Target mix" parts={parts} />
      <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-label-sm text-g-600">
        {parts.map((part) => (
          <li key={part.id} className="inline-flex items-center gap-1.5">
            <i aria-hidden className="size-2 rounded-full" style={{ background: allocationColor(part.id) }} />
            {part.label}
            <b className="font-semibold text-ink tabular-nums">{part.percent}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
