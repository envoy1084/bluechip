import { LIMITS } from "./examples.ts"

/** An agent's limits as its page lists them, label and value per row; the examples of several primitives use it. */
export function LimitList({ from = 0, to = LIMITS.length }: { readonly from?: number; readonly to?: number }) {
  return (
    <dl className="grid">
      {LIMITS.slice(from, to).map(([label, value]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 border-b border-g-100 py-[9px] text-[13.5px] last:border-b-0"
        >
          <dt className="text-g-500">{label}</dt>
          <dd className="text-right font-[550] tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
