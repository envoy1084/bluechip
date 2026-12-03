import type { AssistantModel } from "@bluechip/domain/assistant/Models"
import { SettingsRow as Row } from "@bluechip/ui/layout/settings-section"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { setAssistantModelAtom } from "../../../atoms/account.ts"
import { ModelPicker } from "../../../components/ModelPicker.tsx"
import { useAssistantModel } from "../../../hooks/useAssistantModel.ts"
import { track } from "../../../lib/analytics.ts"
import { accountReactivityKey } from "../../../lib/api/client.ts"

/** The assistant's model a new message uses unless you pick another, on plans that offer a choice. */
export function AssistantModelRow() {
  const { choosable, preferred } = useAssistantModel()
  const setAssistantModel = useAtomSet(setAssistantModelAtom, { mode: "promise" })
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!choosable) return null

  const save = async (model: AssistantModel) => {
    if (model === preferred) return
    setSaving(true)
    setFailed(false)
    await setAssistantModel({ payload: { model }, reactivityKeys: [accountReactivityKey] })
      .then(() => track({ _tag: "settings_changed", setting: "assistant_model" }))
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }

  return (
    <Row
      title="Assistant model"
      description={failed ?
        "We couldn't save that. Try again." :
        "Standard thinks harder. Quick answers faster and spends less of the day's budget."}
    >
      <ModelPicker model={preferred} onChange={(model) => void save(model)} disabled={saving} />
    </Row>
  )
}
