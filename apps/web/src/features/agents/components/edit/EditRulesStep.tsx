import type { Agent } from "@bluechip/domain/agents/Agent"
import type { Stock, StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { compareSpecs, type SpecCheck } from "@bluechip/domain/policies/Catalog"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { dayLabel } from "../../model/fieldText.ts"
import { isTemplateId } from "../../model/templateLabel.ts"
import { AgentAtAGlance } from "../spec/AgentAtAGlance.tsx"
import { SpecForm } from "../spec/SpecForm.tsx"

/** The agent's rules to change, marked against the ones in force, with what the new ones allow beside them. */
export function EditRulesStep(
  { agent, spec, latest, stocks, nameOf, onChange, checkNow, onReview }: Readonly<{
    agent: Agent
    spec: AgentSpec
    /** The last spec check that came back. */
    latest: SpecCheck | null
    stocks: ReadonlyArray<Stock>
    nameOf: (symbol: StockSymbol) => string
    onChange: (spec: AgentSpec) => void
    checkNow: () => Promise<SpecCheck>
    onReview: () => void
  }>
) {
  // Undo starts the form again, so the target mix editor (which keeps its own rows) shows the rules in force.
  const [formKey, setFormKey] = useState(0)
  const unchanged = compareSpecs(agent.spec, spec).policies.length === 0
  const [reviewing, setReviewing] = useState<"no" | "checking" | "failed">("no")
  const problems = latest?.problems ?? []
  // Going on waits for the check of the rules as they are now.
  const review = async () => {
    setReviewing("checking")
    const read = await checkNow().catch(() => null)
    setReviewing(read === null ? "failed" : "no")
    if (read !== null && read.problems.length === 0) onReview()
  }
  const lockedUntil = agent.lockedUntil === null ? undefined : dayLabel(agent.lockedUntil)
  const template = agent.template !== null && isTemplateId(agent.template) ? agent.template : null

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <SpecForm
        key={formKey}
        spec={spec}
        onChange={onChange}
        stocks={stocks}
        nameOf={nameOf}
        template={template}
        before={agent.spec}
        problems={problems}
        slippage={latest?.slippage}
      />

      <div className="min-w-0 lg:sticky lg:top-[76px]">
        <AgentAtAGlance
          spec={spec}
          nameOf={nameOf}
          lockedLine={unchanged ?
            (lockedUntil === undefined ? "Locked with Face ID" : `Locked with Face ID until ${lockedUntil}`) :
            "These changes aren't locked yet"}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-ink/7 pt-4 lg:col-span-2">
        <ButtonLink
          variant="ghost"
          render={<Link to="/agents/$agentId" params={{ agentId: agent.id }} />}
        >
          Cancel
        </ButtonLink>
        <div className="flex flex-wrap items-center gap-2">
          {!unchanged && (
            <Button
              variant="ghost"
              onClick={() => {
                onChange(agent.spec)
                setFormKey((key) => key + 1)
              }}
            >
              Undo changes
            </Button>
          )}
          {reviewing === "failed" ?
            (
              <span role="alert" className="text-label-sm font-medium text-loss">
                We couldn't check these rules. Try again.
              </span>
            ) :
            null}
          <Button disabled={unchanged || problems.length > 0 || reviewing === "checking"} onClick={() => void review()}>
            Review changes<Icon name="arrow-right" size={16} />
          </Button>
        </div>
      </div>
    </div>
  )
}
