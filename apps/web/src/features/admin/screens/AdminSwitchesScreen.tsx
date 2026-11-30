import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { Switch as SwitchState, SwitchName } from "@bluechip/domain/plans/Switches"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldDescription, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Switch } from "@bluechip/ui/components/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bluechip/ui/components/table"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { localTimeZone } from "../../../lib/localTime.ts"
import { adminSwitchesAtom, setSwitchAtom, switchesChanged } from "../atoms/admin.ts"
import { AdminPageTitle } from "../components/AdminFrame.tsx"
import { SupportNote } from "../components/SupportNote.tsx"
import { useAdminRole } from "../hooks/useAdminRole.ts"
import { changeBlocked } from "../model/adminAccess.ts"
import { reasonProblem } from "../model/adminReason.ts"
import { SWITCH_LABELS, switchScope } from "../model/switchText.ts"

/** Turning one switch on or off: why, and for trading, which stocks it stops (none named: every stock). */
function TurnForm({ current, onDone }: Readonly<{ current: SwitchState; onDone: () => void }>) {
  const setSwitch = useAtomSet(setSwitchAtom, { mode: "promise" })
  const [reason, setReason] = useState("")
  const [stocks, setStocks] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const turningOff = current.on
  const label = SWITCH_LABELS.find((each) => each.name === current.name)?.label ?? current.name

  const submit = () => {
    const problem = reasonProblem(reason, "change")
    if (problem !== null) return setErrors({ reason: problem })
    setSaving(true)
    setFailed(false)
    setSwitch({
      params: { name: current.name },
      payload: {
        requestId: crypto.randomUUID() as never,
        on: !turningOff,
        stocks: turningOff ?
          stocks.split(",").map((stock) => stock.trim().toUpperCase()).filter((stock) => stock !== "") as Array<
            StockSymbol
          > :
          [],
        reason: reason.trim()
      },
      reactivityKeys: switchesChanged
    }).then(onDone, () => {
      setFailed(true)
      setSaving(false)
    })
  }

  return (
    <Form className="gap-4 rounded-lg bg-white p-5 shadow-e2" errors={errors} onFormSubmit={submit}>
      {turningOff && current.name === "trading" ?
        (
          <Field>
            <FieldLabel>Stocks</FieldLabel>
            <Input
              value={stocks}
              onChange={(event) => setStocks(event.currentTarget.value)}
              placeholder="NVDA, TSLA"
              className="sm:max-w-[320px]"
            />
            <FieldDescription>Empty: every stock stops.</FieldDescription>
          </Field>
        ) :
        null}
      <AdminReasonField
        label={turningOff ? `Why turn off ${label.toLowerCase()}?` : `Why turn ${label.toLowerCase()} back on?`}
        value={reason}
        onValueChange={setReason}
        description="Kept with the switch, and shown with it here."
      />
      {failed ?
        (
          <Alert variant="destructive">
            <AlertDescription>We couldn't change the switch. Nothing changed. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex gap-2">
        <Button type="submit" variant={turningOff ? "danger" : "primary"} loading={saving}>
          {turningOff ? "Turn off" : "Turn on"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>{turningOff ? "Keep it on" : "Keep it off"}</Button>
      </div>
    </Form>
  )
}

/** The global switches: each on, or off with what it stops and why. Changing one asks for the reason first. */
export function AdminSwitchesScreen() {
  const switches = useAtomValue(adminSwitchesAtom)
  const refresh = useAtomRefresh(adminSwitchesAtom)
  const role = useAdminRole()
  const [asking, setAsking] = useState<SwitchName | null>(null)
  const blocked = changeBlocked(role)
  const timeZone = localTimeZone()

  const table = () => {
    if (AsyncResult.isFailure(switches)) return <LoadProblem what="the switches" onRetry={refresh} />
    if (!AsyncResult.isSuccess(switches)) {
      return (
        <div aria-busy className="grid gap-3 rounded-lg bg-white p-5 shadow-e2">
          {SWITCH_LABELS.map((each) => <SkeletonBlock key={each.name} className="h-8 w-full" />)}
        </div>
      )
    }

    const byName = new Map(switches.value.map((each) => [each.name, each]))
    const current = asking === null ? undefined : byName.get(asking)

    return (
      <>
        <div className="relative min-w-0 overflow-x-auto rounded-lg bg-white shadow-e2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Switch</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="max-md:hidden">Stops</TableHead>
                <TableHead className="max-md:hidden">Why</TableHead>
                <TableHead className="pr-5">
                  <span className="sr-only">On or off</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SWITCH_LABELS.map((each) => {
                const state = byName.get(each.name)
                if (state === undefined) return null
                return (
                  <TableRow key={each.name}>
                    <TableCell className="pl-5 whitespace-normal">
                      <span className="font-[550]">{each.label}</span>
                      {state.on ?
                        null :
                        (
                          <span className="block text-caption text-g-500 md:hidden">
                            {switchScope(state)}: {state.reason ?? "no reason given"}
                          </span>
                        )}
                    </TableCell>
                    <TableCell>
                      {state.on ?
                        <StatusPill tone="positive">On</StatusPill> :
                        <StatusPill tone="negative">Off</StatusPill>}
                    </TableCell>
                    <TableCell className="text-g-600 max-md:hidden">{switchScope(state) ?? "Nothing"}</TableCell>
                    <TableCell className="min-w-[180px] whitespace-normal text-g-600 max-md:hidden">
                      {state.reason ?? "None"}
                      {state.changedAt === null ?
                        null :
                        (
                          <span className="block text-caption text-g-400">
                            {formatDate(DateTime.toDateUtc(state.changedAt), { timeZone })}
                          </span>
                        )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Switch
                        checked={state.on !== (asking === each.name)}
                        disabled={blocked !== null}
                        aria-label={`${each.label} on`}
                        onCheckedChange={() => setAsking(asking === each.name ? null : each.name)}
                      />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        {current === undefined
          ? null
          : <TurnForm key={current.name} current={current} onDone={() => setAsking(null)} />}
      </>
    )
  }

  return (
    <>
      <AdminPageTitle
        title="Switches"
        sub="Parts of bluechip turned off for everyone, with why."
        actions={blocked === null ? undefined : <SupportNote />}
      />
      {table()}
    </>
  )
}
