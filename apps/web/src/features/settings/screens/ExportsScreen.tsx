import { EXPORT_DAYS } from "@bluechip/domain/exports/Export"
import { RequestId } from "@bluechip/domain/Ids"
import { ExportRow } from "@bluechip/ui/bluechip/export-row"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { useInterval } from "usehooks-ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { BackToSettings } from "../../../components/layout/BackToSettings.tsx"
import { LimitSlot } from "../../../components/LimitSlot.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { planReactivityKey } from "../../../lib/api/client.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { createExportAtom, exportsAtom, exportsReactivityKey } from "../atoms/settings.ts"
import { ExportForm, type ExportRequest } from "../components/ExportForm.tsx"
import { exportProblem, exportRow } from "../model/exportText.ts"

/** Exports of your history: ask for one, then download it while its link lasts. */
export function ExportsScreen() {
  const exports = useAtomValue(exportsAtom)
  const refresh = useAtomRefresh(exportsAtom)
  const create = useAtomSet(createExportAtom, { mode: "promise" })
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const now = useNow(60_000)
  const timeZone = localTimeZone()

  const list = AsyncResult.isSuccess(exports) ?
    [...exports.value].sort((a, b) => DateTime.toEpochMillis(b.createdAt) - DateTime.toEpochMillis(a.createdAt)) :
    []

  // An export is built in the background, and nothing on the live stream says when it's done: look again until it is.
  useInterval(refresh, list.some((each) => each.status === "building") ? 3000 : null)

  const request = (asked: ExportRequest) => {
    setProblem(undefined)
    return create({
      payload: { requestId: RequestId.make(crypto.randomUUID()), ...asked },
      reactivityKeys: [exportsReactivityKey, planReactivityKey]
    }).then(() => undefined, (error: unknown) => setProblem(exportProblem(error)))
  }

  return (
    <AppPage title="Exports" actions={<BackToSettings />}>
      <SettingsSection
        title="Ask for an export"
        description={`Your history as a file. It's built in a moment and can be downloaded for ${EXPORT_DAYS} days.`}
        illustration="receipt"
      >
        <ExportForm onRequest={request} />
        {problem === undefined ? null : <p role="alert" className="pb-4 text-label text-loss">{problem}</p>}
      </SettingsSection>
      <LimitSlot limits={["exports.perMonth"]} />

      <SettingsSection title="Your exports">
        {AsyncResult.isFailure(exports) ?
          <LoadProblem what="your exports" onRetry={refresh} size="sm" className="my-4" /> :
          !AsyncResult.isSuccess(exports) ?
          (
            <div className="divide-y divide-g-100">
              <ExportRow state="loading" />
              <ExportRow state="loading" />
            </div>
          ) :
          list.length === 0 ?
          (
            <IllustratedEmpty illustration="receipt" size={96} variant="plain" compact title="No exports yet">
              Ask for one above. It shows here with its download link.
            </IllustratedEmpty>
          ) :
          (
            <div className="divide-y divide-g-100">
              {list.map((each) => (
                <ExportRow
                  key={each.id}
                  {...exportRow(each, now, timeZone)}
                  onRetry={() => void request({ kind: each.kind, format: each.format, taxYear: each.taxYear })}
                />
              ))}
            </div>
          )}
      </SettingsSection>
    </AppPage>
  )
}
