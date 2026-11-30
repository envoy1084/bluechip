import type { Stock, StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { SpecCheck } from "@bluechip/domain/policies/Catalog"
import type { TemplateId } from "@bluechip/domain/policies/Templates"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AgentAtAGlance } from "../spec/AgentAtAGlance.tsx"
import { SpecForm } from "../spec/SpecForm.tsx"

/**
 * Step two: its rules, picked and set, with what they allow read back beside them as you go. Going on waits for the
 * spec check of the rules as they are.
 */
export function PoliciesStep(
  { spec, latest, template, stocks, nameOf, onChange, checkNow, onBack, onReview }: Readonly<{
    spec: AgentSpec
    /** The last spec check that came back. */
    latest: SpecCheck | null
    template: TemplateId | null
    stocks: ReadonlyArray<Stock>
    nameOf: (symbol: StockSymbol) => string
    onChange: (spec: AgentSpec) => void
    checkNow: () => Promise<SpecCheck>
    onBack: () => void
    onReview: () => void
  }>
) {
  // What's missing is said once you try to go on, not while you're still choosing.
  const [tried, setTried] = useState<"no" | "problems" | "failed" | "checking">("no")
  const review = async () => {
    setTried("checking")
    const read = await checkNow().catch(() => null)
    if (read === null) return setTried("failed")
    if (read.problems.length > 0) return setTried("problems")
    onReview()
  }

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <SpecForm
        spec={spec}
        onChange={onChange}
        stocks={stocks}
        nameOf={nameOf}
        template={template}
        problems={latest?.problems ?? []}
        slippage={latest?.slippage}
        showProblems={tried !== "no"}
      />

      {/* Going on sits right under what the rules allow, as the review's lock sits under what it locks. */}
      <div className="grid min-w-0 gap-3 lg:sticky lg:top-[76px]">
        <AgentAtAGlance spec={spec} nameOf={nameOf} />

        {tried === "problems" && (latest?.problems.length ?? 0) > 0 ?
          <p role="alert" className="text-label-sm font-medium text-loss">Fix what's marked to review it.</p> :
          tried === "failed" ?
          (
            <p role="alert" className="text-label-sm font-medium text-loss">
              We couldn't check these rules. Try again.
            </p>
          ) :
          null}
        <Button className="w-full" disabled={tried === "checking"} onClick={() => void review()}>
          Review<Icon name="arrow-right" size={16} />
        </Button>
        <Button variant="ghost" className="w-full" onClick={onBack}>
          <Icon name="arrow-left" size={16} />Back
        </Button>
      </div>
    </div>
  )
}
