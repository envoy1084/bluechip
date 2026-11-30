import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { SpecCheck } from "@bluechip/domain/policies/Catalog"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm, useStore } from "@tanstack/react-form"
import { useCallback, useEffect, useRef, useState } from "react"
import { checkSpecAtom } from "../atoms/policies.ts"
import { budgetSetByHand, withProposedBudget } from "../model/slippageText.ts"

/** Where the spec check stands for the rules in the form. */
export type SpecChecking =
  | { readonly status: "checking" }
  | { readonly status: "checked"; readonly check: SpecCheck }
  | { readonly status: "failed" }

// How long the rules rest before the server reads them again.
const CHECK_DEBOUNCE_MS = 300

/**
 * An agent's name and rules as a form. Its async validation is bluechip's spec check (`POST /sessions/check`, against
 * `before`, the rules in force, or `null` for a new agent), debounced: its problems are the form's errors, and what it
 * read (the scope, the proposed slippage budget) is `checking`. A new agent's weekly slippage follows the proposal
 * until it's set by hand; a change's never moves on its own. The name is validated where it's edited, with the
 * domain's `AgentName`.
 */
export function useAgentForm(
  { name, spec, before }: Readonly<{ name: string; spec: AgentSpec; before: AgentSpec | null }>
) {
  const check = useAtomSet(checkSpecAtom, { mode: "promise" })
  const [checking, setChecking] = useState<SpecChecking>({ status: "checking" })
  // The last check that came back, kept while the next one reads, so what it said doesn't blink.
  const [latest, setLatest] = useState<SpecCheck | null>(null)
  const budgetByHand = useRef(before !== null)
  // The last check, by the spec it read: a name typed or a check asked twice reads nothing again.
  const last = useRef<{ readonly spec: AgentSpec; readonly result: Promise<SpecCheck> } | null>(null)

  const checkSpec = useCallback((draft: AgentSpec): Promise<SpecCheck> => {
    if (last.current?.spec === draft) return last.current.result

    setChecking({ status: "checking" })
    const result = check({ payload: { spec: draft, before } })
    last.current = { spec: draft, result }
    result.then(
      (read) => {
        if (last.current?.result !== result) return
        setLatest(read)
        setChecking({ status: "checked", check: read })
      },
      () => {
        if (last.current?.result !== result) return
        last.current = null
        setChecking({ status: "failed" })
      }
    )
    return result
  }, [check, before])

  const form = useForm({
    defaultValues: { name, spec },
    asyncAlways: true,
    validators: {
      onChangeAsyncDebounceMs: CHECK_DEBOUNCE_MS,
      onChangeAsync: async ({ value }) => {
        const read = await checkSpec(value.spec).catch(() => null)
        return read === null || read.problems.length === 0 ? undefined : read.problems
      }
    }
  })

  const current = useStore(form.store, (state) => state.values.spec)

  // The rules it starts with are checked once, as every change after is.
  useEffect(() => {
    void form.validate("change")
  }, [form])

  // A new agent's budget follows what bluechip proposes for its trading, until it's set by hand.
  useEffect(() => {
    if (checking.status !== "checked" || budgetByHand.current) return
    const proposed = withProposedBudget(current, checking.check.slippage)
    if (proposed !== null && last.current?.spec === current) form.setFieldValue("spec", proposed)
  }, [checking, current, form])

  const setSpec = useCallback((next: AgentSpec) => {
    if (budgetSetByHand(form.state.values.spec, next)) budgetByHand.current = true
    form.setFieldValue("spec", next)
  }, [form])

  /** The check of the rules as they are now, now: for a step that can't go on without it. */
  const checkNow = useCallback(() => checkSpec(form.state.values.spec), [checkSpec, form])

  const retry = useCallback(() => {
    last.current = null
    void form.validate("change")
  }, [form])

  return { form, spec: current, setSpec, checking, latest, checkNow, retry }
}

/** The form {@link useAgentForm} makes, for the steps that edit its fields. */
export type AgentFormApi = ReturnType<typeof useAgentForm>["form"]
