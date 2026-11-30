import type { Override } from "@bluechip/domain/plans/Plan"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Form } from "@bluechip/ui/components/field"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bluechip/ui/components/table"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import { useState } from "react"
import { entitlementLabel, entitlementValueText } from "../../../lib/entitlementWords.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { removeOverrideAtom, usageChanged } from "../atoms/admin.ts"
import { type AdminRole, changeBlocked } from "../model/adminAccess.ts"
import { reasonProblem } from "../model/adminReason.ts"
import { SupportNote } from "./SupportNote.tsx"

/** Removing one override: why, then the button that sends it back to the plan's value. */
function RemoveForm(
  { override, onDone }: Readonly<{ override: Override; onDone: () => void }>
) {
  const remove = useAtomSet(removeOverrideAtom, { mode: "promise" })
  const [reason, setReason] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [removing, setRemoving] = useState(false)
  const [failed, setFailed] = useState(false)

  const submit = () => {
    const problem = reasonProblem(reason, "change")
    if (problem !== null) return setErrors({ reason: problem })
    setRemoving(true)
    setFailed(false)
    remove({
      params: { id: override.id },
      payload: { requestId: crypto.randomUUID() as never, reason: reason.trim() },
      reactivityKeys: usageChanged
    }).then(onDone, () => {
      setFailed(true)
      setRemoving(false)
    })
  }

  return (
    <Form className="gap-3 rounded-md bg-g-50 p-3.5" errors={errors} onFormSubmit={submit}>
      <AdminReasonField
        label={`Why remove ${entitlementLabel(override.key).toLowerCase()}?`}
        value={reason}
        onValueChange={setReason}
        placeholder="The beta ended"
      />
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't remove it. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" size="sm" loading={removing}>Remove override</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Keep it</Button>
      </div>
    </Form>
  )
}

/** A user's overrides on top of their plan: what, the value, until when and why, each to remove with a reason. */
export function OverridesTable({ overrides, role }: Readonly<{ overrides: ReadonlyArray<Override>; role: AdminRole }>) {
  const [removing, setRemoving] = useState<string | null>(null)
  const blocked = changeBlocked(role)
  const timeZone = localTimeZone()
  const until = (override: Override) =>
    override.until === null ? "Until removed" : `Until ${formatDate(DateTime.toDateUtc(override.until), { timeZone })}`

  return (
    <section aria-label="Overrides" className="grid min-w-0 gap-3 rounded-lg bg-white p-5 shadow-e2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Overrides</h2>
        {blocked === null || overrides.length === 0 ? null : <SupportNote />}
      </div>
      {overrides.length === 0 ?
        <p className="text-label text-g-500">No overrides: the plan applies.</p> :
        (
          <div className="relative -mx-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Entitlement</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead className="max-md:hidden">Until</TableHead>
                  <TableHead className="max-md:hidden">Reason</TableHead>
                  <TableHead className="pr-5">
                    <span className="sr-only">Remove</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overrides.flatMap((override) => [
                  <TableRow key={override.id}>
                    <TableCell className="pl-5 whitespace-normal">
                      <span className="grid">
                        <b className="font-[550]">{entitlementLabel(override.key)}</b>
                        <code className="text-caption text-g-500">{override.key}</code>
                        <span className="text-caption text-g-500 md:hidden">{until(override)}, {override.reason}</span>
                      </span>
                    </TableCell>
                    <TableCell>{entitlementValueText(override.key, override.value)}</TableCell>
                    <TableCell className="whitespace-nowrap max-md:hidden">{until(override)}</TableCell>
                    <TableCell className="min-w-[180px] whitespace-normal max-md:hidden">{override.reason}</TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-loss"
                        disabled={blocked !== null || removing === override.id}
                        onClick={() => setRemoving(override.id)}
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>,
                  removing === override.id ?
                    (
                      <TableRow key={`${override.id}-remove`}>
                        <TableCell colSpan={5} className="px-5 whitespace-normal">
                          <RemoveForm override={override} onDone={() => setRemoving(null)} />
                        </TableCell>
                      </TableRow>
                    ) :
                    null
                ])}
              </TableBody>
            </Table>
          </div>
        )}
    </section>
  )
}
