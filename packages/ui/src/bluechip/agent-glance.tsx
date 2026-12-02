import type { ComponentProps, ReactNode } from "react"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { StatGrid, StatTile } from "./stat-tile.tsx"
import { TickerChip } from "./ticker-chip.tsx"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AgentGlanceProps extends Omit<ComponentProps<"section">, "children"> {
  /** The stocks it may trade, by symbol. */
  readonly stocks: ReadonlyArray<string>
  /** Which way it trades: "Buys and sells". */
  readonly direction?: string | null
  /** Its three numbers: "A day $250", "At once $100", "Trades a day No limit". */
  readonly stats: ReadonlyArray<{ readonly label: string; readonly value: ReactNode }>
  /** Its other rules, each once: what it may do (`can`), then the limits it never passes (`never`). */
  readonly rules: ReadonlyArray<{ readonly kind: "can" | "never"; readonly text: string }>
  /** Under it, like where its lock stands and "Edit rules". */
  readonly footer?: ReactNode
  /** `card` on a page (the default); `well`, sunk into a card around it, as in chat. */
  readonly tone?: "card" | "well"
}

/**
 * An agent's rules at a glance, the same wherever they're shown: its stocks, which way it trades, its three numbers,
 * then each other rule once (a check for what it may do, a quiet shield for a limit it never passes, never a red cross
 * that reads as a failure), and a footer.
 *
 * **Example** (A stock picker's rules)
 *
 * ```tsx
 * import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
 *
 * <AgentGlance
 *   stocks={["NVDA", "TSLA"]}
 *   direction="Buys and sells"
 *   stats={[{ label: "A day", value: "$500" }, { label: "At once", value: "$100" }]}
 *   rules={[
 *     { kind: "can", text: "Trade through Aerodrome" },
 *     { kind: "never", text: "Never put over 30% of your money in one stock" }
 *   ]}
 * />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AgentGlance(
  { stocks, direction, stats, rules, footer, tone = "card", className, ...props }: AgentGlanceProps
) {
  const well = tone === "well"

  return (
    <section
      data-slot="agent-glance"
      data-tone={tone}
      aria-label="Its rules at a glance"
      className={cn(
        "overflow-hidden",
        well ? "rounded-[12px] surface-well" : "rounded-lg bg-white shadow-e2",
        className
      )}
      {...props}
    >
      <div className={cn("grid gap-3", well ? "px-3 pt-3 pb-2.5" : "px-[18px] py-4")}>
        <div className="flex items-center justify-between gap-3">
          {well ?
            null :
            <h3 className="text-[16px] font-semibold tracking-[-0.015em]">At a glance</h3>}
          {direction === undefined || direction === null ?
            null :
            (
              <span className="inline-flex h-[18px] items-center rounded-full bg-blue-50 px-1.5 text-caption-sm font-semibold text-blue">
                {direction}
              </span>
            )}
        </div>
        {stocks.length === 0 ?
          <p className="text-label text-g-500">No stocks yet. Pick the ones it may trade.</p> :
          (
            <ul aria-label="Its stocks" className="flex flex-wrap gap-1.5">
              {stocks.map((symbol) => (
                <li key={symbol}>
                  <TickerChip symbol={symbol} size="sm" />
                </li>
              ))}
            </ul>
          )}
      </div>

      <StatGrid
        className={cn(
          "grid-cols-3 border-y border-g-100 sm:grid-cols-3",
          well ? "px-3 py-2.5" : "bg-g-50/60 px-[18px] py-3.5"
        )}
      >
        {stats.map((stat) => <StatTile key={stat.label} label={stat.label} value={stat.value} />)}
      </StatGrid>

      {rules.length === 0 ?
        null :
        (
          <div className={cn("grid gap-2", well ? "px-3 py-3" : "px-[18px] py-4")}>
            {(["can", "never"] as const).map((kind) => {
              const lines = rules.filter((rule) => rule.kind === kind)
              return lines.length === 0 ?
                null :
                (
                  <ul key={kind} aria-label={kind === "can" ? "It can" : "It can never"} className="grid gap-2">
                    {lines.map((rule) => (
                      <li
                        key={rule.text}
                        className="grid grid-cols-[18px_1fr] gap-1.5 text-[13.5px] leading-[1.45] text-g-800"
                      >
                        <Icon
                          name={kind === "can" ? "check" : "shield"}
                          size={14}
                          className={cn("mt-0.5", kind === "can" ? "text-gain" : "text-g-400")}
                        />
                        <span>{rule.text}</span>
                      </li>
                    ))}
                  </ul>
                )
            })}
          </div>
        )}

      {footer === undefined ?
        null :
        <div className={cn("border-t border-g-100", well ? "px-3 py-2.5" : "px-[18px] py-3")}>{footer}</div>}
    </section>
  )
}
