import { asksFirst, type AutomationDraft, describeAutomation } from "@bluechip/domain/automations/Automation"
import { LimitReached } from "@bluechip/domain/Errors"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { complete } from "@bluechip/domain/policies/Catalog"
import { useStore } from "@tanstack/react-form"
import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys"
import { type ReactNode, useId, useMemo, useRef, useState } from "react"
import { useAutomationCheck } from "../../hooks/useAutomationCheck.ts"
import { useAutomationForm } from "../../hooks/useAutomationForm.ts"
import { useChangedPhrases } from "../../hooks/useChangedPhrases.ts"
import { saveProblem } from "../../model/automationText.ts"
import { type DraftFields, suggestedName, toDraft } from "../../model/drafts.ts"
import { type Part, problemAt, schemaProblems } from "../../model/problems.ts"
import { offeredStarters, starterOf, starterRecipe } from "../../model/starters.ts"
import { AutomationForm } from "./AutomationForm.tsx"
import type { EditorContext } from "./editorContext.ts"
import { EditorSummary } from "./EditorSummary.tsx"
import { type Reading, SaveBar, SaveProblems } from "./SaveBar.tsx"
import { StarterPicker } from "./StarterPicker.tsx"

const SHORTCUT = "Mod+Enter"

/**
 * The editor of one automation: ideas to start from (with `starters`, on a page), its parts (When, Only if, Then,
 * More settings) and, beside them on a page or above them in a sheet, what it will do in a sentence that follows
 * every edit, its name and who trades; then Save, always in reach, with what stops it. Saving goes through `onSave`,
 * which fails with the API's error when bluechip refuses.
 */
export function AutomationEditor(
  { initial, context, spec, whoTrades, unsaved, saveLabel, footer, onSave, starters = false, compact = false }:
    Readonly<{
      initial: DraftFields
      context: Omit<EditorContext, "check">
      /** The policies of the agent it trades through; `null` for your own trades. */
      spec: AgentSpec | null
      /** Who trades, in words or as a picker. */
      whoTrades: ReactNode
      /** Read here, not by bluechip: for an agent that isn't saved yet. */
      unsaved?: { readonly spec: AgentSpec; readonly nameOf: (symbol: StockSymbol) => string } | undefined
      saveLabel: string
      /** Beside Save: Cancel. */
      footer?: ReactNode
      onSave: (draft: AutomationDraft) => Promise<unknown>
      /** Offers ideas to start from, above the steps: for a new automation. */
      starters?: boolean
      /** In a sheet: one column whatever the window's width, Save at the bottom. */
      compact?: boolean
    }>
) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const formatShortcut = useFormatForDisplay()
  const [problem, setProblem] = useState<string | null>(null)
  // Each idea picked starts the parts again, so their checks take new places.
  const [revision, setRevision] = useState(0)

  const form = useAutomationForm(initial, {
    onChange: () => setProblem(null),
    onSubmit: async (value) => {
      try {
        await onSave(toDraft(value, describeAutomation(value, context.nameOf).action))
      } catch (error) {
        // The plan's refusal shows as its notice, beside the editor's other problems.
        setProblem(error instanceof LimitReached ? null : saveProblem(error))
      }
    }
  })
  const fields = useStore(form.store, (state) => state.values)
  const saving = useStore(form.store, (state) => state.isSubmitting)
  const schemaErrors = useStore(form.store, (state) => state.errorMap.onChange)

  // Read here as you type, so the sentence never waits for bluechip; bluechip's check says what can't run.
  const description = describeAutomation(fields, context.nameOf)
  const draft = useMemo(() => toDraft(fields, description.action), [fields, description.action])
  const { checking, retry } = useAutomationCheck(draft, unsaved)
  const said = useChangedPhrases(description)

  const problems = [
    ...schemaProblems(schemaErrors as Readonly<Record<string, unknown>> | undefined),
    ...(checking.status === "checked" ? checking.check.problems : [])
  ]
  const reading: Reading = checking.status === "checked" ?
    problems.length === 0 ? "ready" : "problems" :
    checking.status
  const ready = reading === "ready" && !saving

  const editor: EditorContext = {
    ...context,
    check: { spec: spec === null ? null : complete(spec), trigger: fields.trigger.type, asking: asksFirst(fields) }
  }

  const idOf = (part: Part, index: number | null) =>
    part === "conditions" && index !== null ? `${id}-conditions-${index}` : `${id}-${part}`

  const jump = (target: string) => {
    const element = document.getElementById(target)
    if (element === null) return
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    element.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" })
    element.focus({ preventScroll: true })
  }

  const save = () => {
    if (ready) void form.handleSubmit()
  }

  // ⌘ or Ctrl with Enter saves from anywhere in the editor, a text field included.
  useHotkey(SHORTCUT, save, { target: root, meta: { name: saveLabel } })

  const summary = (
    <form.Field name="name">
      {(field) => (
        <EditorSummary
          phrases={said.phrases}
          changed={said.changed}
          draft={{ ...fields, name: field.state.value }}
          nameId={idOf("name", null)}
          namePlaceholder={suggestedName(description.action)}
          nameProblem={problemAt(problems, "name", null, null)}
          whoTrades={whoTrades}
          onName={field.handleChange}
          targetOf={(phrase) => idOf(phrase.part, phrase.index)}
          onJump={(phrase) => jump(idOf(phrase.part, phrase.index))}
        />
      )}
    </form.Field>
  )

  const parts = (
    <AutomationForm
      key={revision}
      form={form}
      draft={fields}
      context={editor}
      problems={problems}
      settingsSummary={description.settings}
      idOf={idOf}
    />
  )

  const ideas = starters && !compact ?
    (
      <StarterPicker
        value={starterOf(fields)}
        starters={offeredStarters({ spec })}
        onPick={(picked) => {
          const stock = context.stocks[0]!
          const recipe = starterRecipe(picked, {
            symbol: stock.symbol,
            name: stock.name,
            price: stock.reference?.price ?? stock.price?.price ?? null
          })
          form.reset({ ...fields, ...recipe }, { keepDefaultValues: true })
          setRevision(revision + 1)
          setProblem(null)
        }}
      />
    ) :
    null

  const saveProblems = (
    <SaveProblems
      reading={reading}
      problems={problems}
      saveProblem={problem}
      onRetry={retry}
      onJump={(found) => jump(idOf(found.part, found.index))}
    />
  )

  const bar = (stacked: boolean, className: string) => (
    <SaveBar
      reading={reading}
      count={problems.length}
      ready={ready}
      saving={saving}
      saveLabel={saveLabel}
      footer={footer}
      shortcut={formatShortcut(SHORTCUT)}
      stacked={stacked}
      className={className}
      onSave={save}
    />
  )

  if (compact) {
    return (
      <div ref={root} className="grid gap-4">
        {summary}
        {parts}
        {saveProblems}
        {bar(false, "sticky bottom-0 z-[5]")}
      </div>
    )
  }

  // The page reads in the order it shows: the sentence, its name and who trades (which decides what the form offers),
  // the parts, then Save. One column up to the large width, Save floating at the bottom; then the parts beside a
  // sticky column with the sentence and Save. Save is in that column or after the parts, whichever the width shows.
  return (
    <div ref={root} className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 gap-3 lg:sticky lg:top-[76px] lg:col-start-2 lg:row-start-1">
        {summary}
        <div className="grid gap-3 empty:hidden max-lg:hidden">{saveProblems}</div>
        {bar(true, "z-[5] max-lg:hidden")}
      </div>
      <div className="grid min-w-0 gap-[18px] lg:col-start-1 lg:row-start-1">
        {ideas}
        {parts}
      </div>
      <div className="grid gap-3 empty:hidden lg:hidden">{saveProblems}</div>
      {bar(true, "sticky bottom-3 z-[5] lg:hidden")}
    </div>
  )
}
