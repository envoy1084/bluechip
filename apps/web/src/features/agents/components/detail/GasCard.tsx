import type { Agent } from "@bluechip/domain/agents/Agent"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { SectionHeader } from "@bluechip/ui/layout/section-header"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type { ReactNode } from "react"
import { gasSettingAtom } from "../../../../atoms/gas.ts"
import { agentPerformanceAtom } from "../../atoms/performance.ts"
import { modeLine, paidLine, sponsoredLine } from "../../model/gasText.ts"
import { SCOPE_WORDS } from "../../model/scopeWords.ts"

// A value still loading keeps its row's height; one that failed says so in place.
function valueOf<A>(result: AsyncResult.AsyncResult<A, unknown>, words: (value: A) => string): ReactNode {
  if (AsyncResult.isSuccess(result)) return words(result.value)
  if (AsyncResult.isInitial(result)) return <SkeletonBlock className="h-4 w-28" />
  return <span className="font-normal text-g-500">Couldn't load</span>
}

/**
 * Its gas: what its trades have paid, who pays now and this month's sponsored gas (the account's, which every agent
 * draws on), and what its rules check, which decides how much each trade costs.
 */
export function GasCard({ agent }: Readonly<{ agent: Agent }>) {
  const performance = useAtomValue(agentPerformanceAtom(agent.id))
  const setting = useAtomValue(gasSettingAtom)
  const scope = SCOPE_WORDS[agent.scope]

  return (
    <section aria-labelledby={`gas-${agent.id}`} className="grid content-start gap-3">
      <SectionHeader
        id={`gas-${agent.id}`}
        level="h3"
        title="Gas"
        description="Its trades draw on your account's gas setting."
      />
      <div className="grid gap-3 rounded-lg bg-white p-4 shadow-e1">
        <OrderPreview>
          <OrderPreviewRow label="It has paid">
            {valueOf(performance, (read) => paidLine(read.costs.gasWei))}
          </OrderPreviewRow>
          <OrderPreviewRow label="Paid by">{valueOf(setting, modeLine)}</OrderPreviewRow>
          <OrderPreviewRow label="Sponsored this month" className="flex-wrap">
            {valueOf(setting, sponsoredLine)}
          </OrderPreviewRow>
        </OrderPreview>
        <p className="grid gap-0.5 text-label text-g-600">
          <span className="font-semibold text-g-800">{scope.title}</span>
          {scope.line}
        </p>
        <Link
          to="/settings"
          className="inline-flex items-center gap-1 justify-self-start text-label font-semibold text-blue hover:underline"
        >
          Gas setting<Icon name="arrow-right" size={14} />
        </Link>
      </div>
    </section>
  )
}
