import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { Icon } from "@bluechip/ui/icons/icon"
import type { ReactNode } from "react"
import { specGlance } from "../../../../lib/specGlance.ts"

/**
 * An agent's rules at a glance while you set them, review them or read them on its page (`specGlance`, as chat shows
 * them too); where its lock stands under them once it has one, or a change of them waits.
 */
export function AgentAtAGlance(
  { spec, nameOf, lockedLine, action }: Readonly<{
    spec: AgentSpec
    nameOf: (symbol: StockSymbol) => string
    /** "Locked with Face ID until 21 Feb", "These changes aren't locked yet". */
    lockedLine?: string
    /** Beside the lock line, like "Edit rules" on the review. */
    action?: ReactNode
  }>
) {
  return (
    <AgentGlance
      {...specGlance(spec, nameOf)}
      footer={lockedLine === undefined && action === undefined ?
        undefined :
        (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {lockedLine === undefined ?
              <span /> :
              (
                <span className="inline-flex items-center gap-1.5 text-label-sm text-g-500">
                  <Icon name="lock" size={13} />
                  {lockedLine}
                </span>
              )}
            {action}
          </div>
        )}
    />
  )
}
