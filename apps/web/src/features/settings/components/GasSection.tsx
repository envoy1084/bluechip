import type { GasMode } from "@bluechip/domain/gas/Gas"
import { RequestId } from "@bluechip/domain/Ids"
import { GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { gasSettingAtom } from "../../../atoms/gas.ts"
import { planReactivityKey } from "../../../lib/api/client.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { changeGasModeAtom } from "../atoms/settings.ts"
import { gasChangeProblem, gasPicker } from "../model/gasText.ts"

const NO_BUDGET = { used: 0, limit: 0 }

/** Who pays your trades' gas, with this month's sponsored budget: a choice saved as soon as it's made. */
export function GasSection() {
  const setting = useAtomValue(gasSettingAtom)
  const refresh = useAtomRefresh(gasSettingAtom)
  const change = useAtomSet(changeGasModeAtom, { mode: "promise" })
  // The mode just chosen, shown while it saves, so the choice doesn't jump back and forth.
  const [choosing, setChoosing] = useState<GasMode | undefined>(undefined)
  const [problem, setProblem] = useState<string | undefined>(undefined)

  const choose = (mode: GasMode) => {
    setChoosing(mode)
    setProblem(undefined)
    change({ payload: { requestId: RequestId.make(crypto.randomUUID()), mode }, reactivityKeys: [planReactivityKey] })
      .catch((error: unknown) => setProblem(gasChangeProblem(error)))
      .finally(() => setChoosing(undefined))
  }

  const picker = AsyncResult.isSuccess(setting) ?
    (
      <GasModePicker
        heading={false}
        value={choosing ?? setting.value.mode}
        onValueChange={choose}
        disabled={choosing !== undefined}
        {...gasPicker(setting.value, localTimeZone())}
      />
    ) :
    (
      <GasModePicker
        heading={false}
        state={AsyncResult.isFailure(setting) ? "error" : "loading"}
        budget={NO_BUDGET}
        resetsAt=""
        onRetry={refresh}
      />
    )

  return (
    <SettingsSection
      title="Gas"
      description="Who pays for your trades' gas. Safety actions, like pausing an agent, are always sponsored."
      illustration="bolt"
    >
      <div className="grid gap-3 py-5">
        {picker}
        {problem === undefined ? null : (
          <p role="alert" className="flex items-center gap-1.5 text-label text-g-700">
            <Icon name="error" size={14} className="text-loss" />
            {problem}
          </p>
        )}
      </div>
    </SettingsSection>
  )
}
