import { type AutomationDraft, checkAutomation, describeAutomation } from "@bluechip/domain/automations/Automation"
import type { AutomationCheck } from "@bluechip/domain/automations/Catalog"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { complete } from "@bluechip/domain/policies/Catalog"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer"
import { useEffect, useMemo, useRef, useState } from "react"
import { checkAutomationAtom } from "../atoms/automations.ts"

type Checking =
  | { readonly status: "checking" }
  | { readonly status: "checked"; readonly check: Pick<AutomationCheck, "problems" | "description"> }
  | { readonly status: "failed" }

// Typing in a field changes the draft on every key; bluechip reads it once the typing settles.
const SETTLE_MS = 250

/**
 * bluechip's reading of a draft as it is edited: what can't run and what it does in sentences. Saved agents and your
 * own automations are read by bluechip (`POST /automations/check`) once the edits settle; an agent not saved yet
 * (`unsaved`, in the new agent's flow) is read here, with the same catalog, against the rules it is about to lock.
 */
export function useAutomationCheck(
  draft: AutomationDraft,
  unsaved?: { readonly spec: AgentSpec; readonly nameOf: (symbol: StockSymbol) => string }
) {
  const check = useAtomSet(checkAutomationAtom, { mode: "promise" })
  // Each answer with the draft it read: one for an earlier draft still reads as checking.
  const [answer, setAnswer] = useState<{ readonly draft: AutomationDraft; readonly checking: Checking } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef(draft)

  const local = useMemo(
    () =>
      unsaved === undefined ?
        null :
        {
          problems: checkAutomation(draft, complete(unsaved.spec)),
          description: describeAutomation(draft, unsaved.nameOf)
        },
    [draft, unsaved]
  )

  // Debounced, then asked without waiting: Pacer's async debouncer drops an edit that settles while the check before it
  // is still on its way, which left the editor checking for good.
  const read = useDebouncedCallback((asked: AutomationDraft) => {
    void check({ payload: { draft: asked } }).then(
      (found): Checking => ({ status: "checked", check: found }),
      (): Checking => ({ status: "failed" })
    ).then((checking) => {
      // An answer that comes back after a later edit's would undo it.
      if (asked === latest.current) setAnswer({ draft: asked, checking })
    })
  }, { wait: SETTLE_MS })

  useEffect(() => {
    latest.current = draft
    if (local === null) void read(draft)
  }, [read, draft, local, attempt])

  if (local !== null) return { checking: { status: "checked", check: local } as Checking, retry: () => {} }
  return {
    checking: answer !== null && answer.draft === draft ? answer.checking : { status: "checking" } as Checking,
    retry: () => {
      setAnswer(null)
      setAttempt((count) => count + 1)
    }
  }
}
