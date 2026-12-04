import type { ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

export interface AgentRulesProps {
  /** What it can do, one sentence each: "Buys Apple and Nvidia, up to $250 a day". */
  readonly can?: ReadonlyArray<string>
  /** What it never does: "Sells". Shown as "Never sells". */
  readonly never?: ReadonlyArray<string>
  /** Whether its published rules hash to the terms Base holds for it. */
  readonly verified?: boolean
  /** Under the rules: Copy this agent. */
  readonly action?: ReactNode
  /** `loading` while the rules are read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

const never = (text: string) => `Never ${text.charAt(0).toLowerCase()}${text.slice(1)}`

/**
 * A public agent's rules in words, as its page groups them: what it can do, then what it never does, with whether
 * they were checked on chain ("Rules checked on chain", or that they don't match) and what to do with them.
 */
export function AgentRules(
  { can = NONE, never: nevers = NONE, verified = false, action, state = "ready", className }: AgentRulesProps
) {
  if (state === "loading") {
    return (
      <section data-slot="agent-rules" data-state="loading" aria-busy className={cn("grid gap-3", className)}>
        <SkeletonBlock className="h-40 w-full rounded-lg" />
      </section>
    )
  }

  return (
    <section
      data-slot="agent-rules"
      data-verified={verified}
      className={cn("grid gap-4 rounded-lg bg-white p-5 shadow-e2", className)}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <RuleGroup title="What it can do" rules={can} kind="can" />
        <RuleGroup title="What it never does" rules={nevers.map(never)} kind="never" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-g-100 pt-4">
        {verified ?
          (
            <span className="inline-flex items-center gap-1.5 text-label font-medium text-gain">
              <Icon name="check-circle" size={15} />Rules checked on chain
            </span>
          ) :
          (
            <span className="inline-flex items-center gap-1.5 text-label font-medium text-loss">
              <Icon name="warning" size={15} />Its published rules don't match the chain
            </span>
          )}
        {action}
      </div>
    </section>
  )
}

const NONE: ReadonlyArray<string> = []

function RuleGroup(
  { title, rules, kind }: Readonly<{ title: string; rules: ReadonlyArray<string>; kind: "can" | "never" }>
) {
  return (
    <div className="grid content-start gap-2">
      <h3 className="text-label-sm font-semibold text-g-500">{title}</h3>
      {rules.length === 0 ? <p className="text-body-sm text-g-500">Nothing here.</p> : (
        <ul className="grid gap-1.5">
          {rules.map((rule) => (
            <li key={rule} className="grid grid-cols-[16px_minmax(0,1fr)] items-start gap-2 text-body-sm text-g-800">
              <Icon
                name={kind === "can" ? "check" : "close"}
                size={14}
                className={cn("mt-[3px]", kind === "can" ? "text-gain" : "text-loss")}
              />
              <span className="text-pretty">{rule}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
