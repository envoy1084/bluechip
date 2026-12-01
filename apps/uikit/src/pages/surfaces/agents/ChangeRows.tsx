// A change of an agent's rules, policy by policy (`features/agents/components/spec/SpecChangeRows.tsx` and
// `ChangeMark.tsx`): each value that moves, struck through then the new one, and whether it got tighter or looser.
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"

export type ChangeKind = "tighter" | "looser" | "added" | "removed" | "same"

const CHANGE: Readonly<
  Record<Exclude<ChangeKind, "same">, { readonly label: string; readonly tone: StatusTone; readonly icon: IconName }>
> = {
  tighter: { label: "Tighter", tone: "positive", icon: "shield" },
  added: { label: "New", tone: "positive", icon: "shield" },
  looser: { label: "Looser", tone: "attention", icon: "unlock" },
  removed: { label: "Removed", tone: "attention", icon: "unlock" }
}

/** How a policy compares with the one in force, in a word; nothing when it's the same. */
export function ChangeMark(
  { change, icon = false }: { readonly change: ChangeKind | undefined; readonly icon?: boolean }
) {
  if (change === undefined || change === "same") return null
  const { label, tone, icon: name } = CHANGE[change]
  return <StatusPill tone={tone} {...(icon ? { icon: name } : {})}>{label}</StatusPill>
}

/** One policy that moved: its title, the value that moves and how. */
export interface RuleChange {
  readonly title: string
  readonly label: string
  readonly from: string | null
  readonly to: string | null
  readonly change: ChangeKind
}

/** Example changes: a tighter most at once, a new stock cap, a bigger daily budget. */
export const CHANGES: ReadonlyArray<RuleChange> = [
  { title: "Most at once", label: "Most at once", from: "$150", to: "$100", change: "tighter" },
  { title: "Max in one stock", label: "Max in one stock", from: null, to: "30%", change: "added" },
  { title: "Daily budget", label: "Daily budget", from: "$250", to: "$400", change: "looser" }
]

/** The change as rows, one per policy that moved. */
export function ChangeRows({ changes }: { readonly changes: ReadonlyArray<RuleChange> }) {
  return (
    <ul className="grid @container">
      {changes.map((row) => (
        <li
          key={row.title}
          className="grid gap-x-3 gap-y-1.5 border-b border-g-100 px-[18px] py-3 text-[13.5px] last:border-b-0 @lg:grid-cols-[150px_minmax(0,1fr)_auto] @lg:items-start"
        >
          <span className="font-semibold">{row.title}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-1.5 tabular-nums">
            {row.label === row.title ? null : <span className="text-g-500">{row.label}</span>}
            {row.from === null ? null : <s className="text-g-500">{row.from}</s>}
            {row.from === null || row.to === null ? null : <Icon name="arrow-right" size={14} className="text-g-400" />}
            {row.to === null ? null : <b className="font-semibold">{row.to}</b>}
          </span>
          <ChangeMark change={row.change} icon />
        </li>
      ))}
    </ul>
  )
}
