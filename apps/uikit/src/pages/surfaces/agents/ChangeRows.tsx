// A change of an agent's rules, rule by rule (`features/agents/components/spec/SpecChangeRows.tsx` and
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

/** How a rule compares with the one in force, in a word; nothing when it's the same. */
export function ChangeMark(
  { change, icon = false }: { readonly change: ChangeKind | undefined; readonly icon?: boolean }
) {
  if (change === undefined || change === "same") return null
  const { label, tone, icon: name } = CHANGE[change]
  return <StatusPill tone={tone} {...(icon ? { icon: name } : {})}>{label}</StatusPill>
}

/** One value of a rule that moves: struck through, then the new one. */
export interface MovedValue {
  readonly label: string
  readonly from: string | null
  readonly to: string | null
}

/** One rule that moved: its title, each value that moves and how. */
export interface RuleChange {
  readonly title: string
  readonly moved: ReadonlyArray<MovedValue>
  readonly change: ChangeKind
}

/** Example changes: a tighter most at once, a new stock cap, a bigger daily budget, a wider price check. */
export const CHANGES: ReadonlyArray<RuleChange> = [
  { title: "Most at once", moved: [{ label: "Most at once", from: "$150", to: "$100" }], change: "tighter" },
  { title: "Max in one stock", moved: [{ label: "Max in one stock", from: null, to: "30%" }], change: "added" },
  { title: "Daily budget", moved: [{ label: "Daily budget", from: "$250", to: "$400" }], change: "looser" },
  {
    title: "Fair price",
    moved: [{ label: "Most from Chainlink", from: "1%", to: "1.5%" }, {
      label: "While prices are paused",
      from: "0.5%",
      to: "0.75%"
    }],
    change: "looser"
  }
]

/** The change as rows, one per rule that moved, each value that moves on its own line. */
export function ChangeRows({ changes }: { readonly changes: ReadonlyArray<RuleChange> }) {
  return (
    <ul className="grid">
      {changes.map((row) => (
        <li
          key={row.title}
          className="grid gap-x-3 gap-y-1.5 border-b border-g-100 px-[18px] py-3 text-[13.5px] last:border-b-0 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-start"
        >
          <span className="font-semibold">{row.title}</span>
          <span className="grid min-w-0 gap-1">
            {row.moved.map((value) => (
              <span key={value.label} className="flex min-w-0 flex-wrap items-center gap-1.5 tabular-nums">
                {/* A label that only repeats the row's title ("Max in one stock") is left out. */}
                {value.label === row.title ? null : <span className="text-g-500">{value.label}</span>}
                {value.from === null ? null : <s className="text-g-500">{value.from}</s>}
                {value.from === null || value.to === null ?
                  null :
                  <Icon name="arrow-right" size={14} className="text-g-400" />}
                {value.to === null ? null : <b className="font-semibold">{value.to}</b>}
              </span>
            ))}
          </span>
          <ChangeMark change={row.change} icon />
        </li>
      ))}
    </ul>
  )
}
