import { type Agent, MAX_NAME_LENGTH } from "@bluechip/domain/agents/Agent"
import type { AgentId, RequestId } from "@bluechip/domain/Ids"
import type { Stock, StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { CopyPreview } from "@bluechip/domain/policies/Copy"
import { configOf } from "@bluechip/domain/policies/Policy"
import { trade } from "@bluechip/domain/policies/Trade"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ButtonLink } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect, useState } from "react"
import { stocksAtom } from "../../../atoms/market.ts"
import { copyPreviewAtom } from "../../../atoms/names.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { track } from "../../../lib/analytics.ts"
import { agentAtom, removeAgentAtom } from "../atoms/agents.ts"
import { templatesAtom } from "../atoms/policies.ts"
import { LockStep } from "../components/new/LockStep.tsx"
import { NewAgentShell } from "../components/new/NewAgentShell.tsx"
import { PoliciesStep } from "../components/new/PoliciesStep.tsx"
import { ReviewStep } from "../components/new/ReviewStep.tsx"
import { TemplateStep } from "../components/new/TemplateStep.tsx"
import { useAgentForm } from "../hooks/useAgentForm.ts"
import { copyName } from "../model/copyWords.ts"
import { type Origin, originEventTemplate, originLabel, originOf, originPresets, originSpec } from "../model/origin.ts"
import { type AutomationSlots, type TemplateAutomation, templateAutomations } from "../model/templateAutomations.ts"
import { isTemplateId } from "../model/templateLabel.ts"

const newRequestId = () => crypto.randomUUID() as RequestId

const FIRST: Origin = { kind: "builtIn", template: "stockPicker" }

function Loading() {
  return (
    <AppPage title="New agent">
      <div aria-busy className="grid gap-4">
        <SkeletonBlock className="h-8 w-72" />
        <SkeletonBlock className="h-64 w-full" />
      </div>
    </AppPage>
  )
}

/**
 * A new agent: loads the stocks its rules pick from, then the flow. With `draftId` (a draft the assistant made), the
 * flow starts at its rules, prefilled; with `copyName` (a public agent's label), at the review, its rules copied.
 */
export function NewAgentScreen(
  { draftId, copyName, automations }: Readonly<{
    draftId?: AgentId | undefined
    copyName?: string | undefined
    automations: AutomationSlots
  }>
) {
  const stocks = useAtomValue(stocksAtom)
  const refresh = useAtomRefresh(stocksAtom)
  if (AsyncResult.isSuccess(stocks)) {
    if (copyName !== undefined) return <FromCopy name={copyName} stocks={stocks.value} slots={automations} />
    return draftId === undefined ?
      <NewAgentFlow stocks={stocks.value} start={null} slots={automations} /> :
      <FromDraft id={draftId} stocks={stocks.value} slots={automations} />
  }
  if (AsyncResult.isInitial(stocks)) return <Loading />

  return (
    <AppPage title="New agent">
      <LoadProblem what="the stocks" onRetry={refresh} />
    </AppPage>
  )
}

/**
 * The flow over a draft, once it and the saved templates load (a draft from a saved template starts from it); a
 * draft that's gone or already locked starts the flow afresh.
 */
function FromDraft(
  { id, stocks, slots }: Readonly<{ id: AgentId; stocks: ReadonlyArray<Stock>; slots: AutomationSlots }>
) {
  const agent = useAtomValue(agentAtom(id))
  const templates = useAtomValue(templatesAtom)
  if (AsyncResult.isInitial(agent) || AsyncResult.isInitial(templates)) return <Loading />

  const draft = AsyncResult.isSuccess(agent) && agent.value.status === "draft" ? agent.value : null
  const saved = AsyncResult.isSuccess(templates) ? templates.value.saved : []
  return (
    <NewAgentFlow
      stocks={stocks}
      start={draft === null ? null : { kind: "draft", draft, origin: originOf(draft, saved) }}
      slots={slots}
    />
  )
}

/**
 * The flow over a public agent's rules, copied: once they check out on chain and are fitted to your account, at its
 * review, named "Momentum (copy)". One that can't be copied says why.
 */
function FromCopy(
  { name, stocks, slots }: Readonly<{ name: string; stocks: ReadonlyArray<Stock>; slots: AutomationSlots }>
) {
  const preview = useAtomValue(copyPreviewAtom(name))
  if (AsyncResult.isInitial(preview)) return <Loading />
  if (AsyncResult.isFailure(preview)) {
    return (
      <AppPage title="Copy an agent">
        <IllustratedEmpty
          illustration="magnifier"
          title="This agent can't be copied"
          action={<ButtonLink render={<Link to="/agents/new" />}>Start a new agent</ButtonLink>}
        >
          It isn't public, or its rules don't check out on chain.
        </IllustratedEmpty>
      </AppPage>
    )
  }

  const copied = preview.value
  const origin: Origin = isTemplateId(copied.template) ?
    { kind: "builtIn", template: copied.template } :
    { kind: "scratch" }
  return <NewAgentFlow stocks={stocks} start={{ kind: "copy", preview: copied, origin }} slots={slots} />
}

/**
 * Template, rules, review, then Face ID: nothing is saved until the review's Face ID, which saves a draft and locks
 * it. Its name and rules are one form (`useAgentForm`), checked by the server as they change. Once the lock is sent
 * the page follows it to Base until the agent is live.
 */
function NewAgentFlow(
  { stocks, start, slots }: Readonly<{
    stocks: ReadonlyArray<Stock>
    start:
      | { readonly kind: "draft"; readonly draft: Agent; readonly origin: Origin }
      | { readonly kind: "copy"; readonly preview: CopyPreview; readonly origin: Origin }
      | null
    slots: AutomationSlots
  }>
) {
  const remove = useAtomSet(removeAgentAtom, { mode: "promise" })
  const [step, setStep] = useState<"template" | "rules" | "review">(
    start === null ? "template" : start.kind === "copy" ? "review" : "rules"
  )
  const [origin, setOrigin] = useState<Origin>(() => start === null ? FIRST : start.origin)
  const [initial] = useState(() =>
    start === null ?
      { name: originLabel(FIRST), spec: originSpec(FIRST, []) } :
      start.kind === "copy" ?
      { name: copyName(start.preview.agentName, MAX_NAME_LENGTH), spec: start.preview.spec } :
      { name: start.draft.name, spec: start.draft.spec }
  )
  const { form, spec, setSpec, checking, latest, checkNow, retry } = useAgentForm({ ...initial, before: null })
  const [draft, setDraft] = useState<Agent | null>(start?.kind === "draft" ? start.draft : null)
  const [requestId, setRequestId] = useState(newRequestId)
  const [editProblem, setEditProblem] = useState<string | null>(null)
  const [sent, setSent] = useState<{ readonly agent: Agent; readonly attempt: number } | null>(null)
  // The template's automations, drawn again whenever the rules they were drawn from change.
  const [automations, setAutomations] = useState<
    { readonly spec: AgentSpec; readonly list: ReadonlyArray<TemplateAutomation> } | null
  >(null)

  const startedFrom = originEventTemplate(start === null ? FIRST : start.origin)
  const entry = start === null ? "new" : start.kind === "copy" ? "copy" : "assistant_draft"
  useEffect(() => track({ _tag: "agent_flow_started", template: startedFrom, entry }), [startedFrom, entry])
  const completed = (finished: "template" | "rules" | "review") =>
    track({ _tag: "agent_step_completed", step: finished, template: originEventTemplate(origin) })

  const nameOf = (symbol: StockSymbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol
  const send = (agent: Agent) => setSent((last) => ({ agent, attempt: (last?.attempt ?? 0) + 1 }))
  const firstSend = (agent: Agent) => {
    completed("review")
    send(agent)
  }

  const kept = automations?.list ?? []
  const { Defaults, Saved } = slots
  if (sent !== null) {
    return (
      <LockStep
        key={sent.attempt}
        sent={sent.agent}
        onSent={send}
        Saved={Saved}
        automations={kept}
      />
    )
  }

  const pickOrigin = (picked: Origin) => {
    const name = form.state.values.name
    if (name.trim() === "" || name === originLabel(origin)) form.setFieldValue("name", originLabel(picked))
    setOrigin(picked)
    // A template starts its rules afresh, its slippage at what bluechip proposes: no amount set by hand.
    form.setFieldValue("spec", originSpec(picked, configOf(spec.policies, trade)?.stocks ?? []))
  }

  // A draft saved by a Face ID that didn't finish holds the old rules, so changing them sets it aside first.
  const backToRules = async () => {
    if (draft !== null) {
      try {
        await remove({ params: { id: draft.id }, payload: { requestId: newRequestId() } })
      } catch {
        setEditProblem("We couldn't set the saved draft aside, so the rules can't change yet. Try again.")
        return
      }
      setDraft(null)
    }
    setEditProblem(null)
    setRequestId(newRequestId())
    setStep("rules")
  }

  // A draft from the assistant keeps its rules until they change; then it's set aside and the review saves a new one.
  const toReview = async () => {
    if (draft !== null && spec !== draft.spec) {
      try {
        await remove({ params: { id: draft.id }, payload: { requestId: newRequestId() } })
        setDraft(null)
        setRequestId(newRequestId())
      } catch {
        setSpec(draft.spec)
        setEditProblem("We couldn't set the drafted agent aside, so its rules can't change yet. Try again.")
      }
    }
    if (automations?.spec !== spec) setAutomations({ spec, list: templateAutomations(origin, spec) })
    completed("rules")
    setStep("review")
  }

  if (step === "template") {
    return (
      <NewAgentShell step="Start">
        <TemplateStep
          origin={origin}
          onPick={pickOrigin}
          onContinue={() => {
            completed("template")
            setStep("rules")
          }}
        />
      </NewAgentShell>
    )
  }

  if (step === "rules") {
    return (
      <NewAgentShell step="Rules">
        <PoliciesStep
          spec={spec}
          latest={latest}
          template={originPresets(origin)}
          stocks={stocks}
          nameOf={nameOf}
          onChange={setSpec}
          checkNow={checkNow}
          onBack={() => setStep("template")}
          onReview={() => void toReview()}
        />
      </NewAgentShell>
    )
  }

  return (
    <NewAgentShell step="Review">
      <ReviewStep
        form={form}
        checking={checking}
        onRetry={retry}
        origin={origin}
        nameOf={nameOf}
        draft={draft}
        requestId={requestId}
        onDraft={setDraft}
        onSent={firstSend}
        onEdit={() => void backToRules()}
        editProblem={editProblem}
        copiedFrom={start?.kind === "copy" ? start.preview : null}
        automations={
          <Defaults
            automations={kept}
            spec={spec}
            stocks={stocks}
            nameOf={nameOf}
            onChange={(list) => setAutomations({ spec, list })}
          />
        }
      />
    </NewAgentShell>
  )
}
