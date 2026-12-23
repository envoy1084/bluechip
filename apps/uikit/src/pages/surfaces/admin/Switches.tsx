// The global switches as the console shows them (`features/admin/screens/AdminSwitchesScreen.tsx`): each on, or off
// with what it stops and why, and the form that turns one either way. The states are examples.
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
import { useState } from "react"

const SWITCHES = [
  { name: "trading", label: "Trading" },
  { name: "sponsorship", label: "Sponsored gas" },
  { name: "automations", label: "Automations" },
  { name: "assistant", label: "Assistant" },
  { name: "telegram", label: "Telegram bot" }
] as const

type SwitchName = (typeof SWITCHES)[number]["name"]

interface Off {
  readonly stocks: ReadonlyArray<string>
  readonly reason: string
  readonly changedAt: string
}

/** Turning one switch on or off: why, and for trading, which stocks it stops (none named: every stock). */
function TurnForm(
  { name, label, turningOff, failing, onTurn, onDone }: Readonly<{
    name: SwitchName
    label: string
    turningOff: boolean
    failing: boolean
    onTurn: (off: Off | null) => void
    onDone: () => void
  }>
) {
  const [failed, setFailed] = useState(false)

  return (
    <Form
      className="gap-4 rounded-lg bg-white p-5 shadow-e2"
      onFormSubmit={(values) => {
        if (failing) return setFailed(true)
        const stocks = String(values["stocks"] ?? "").split(",").map((stock) => stock.trim().toUpperCase())
          .filter((stock) => stock !== "")
        onTurn(
          turningOff ? { stocks, reason: String(values["reason"] ?? "").trim(), changedAt: "Wed 23 Dec, 10:02" } : null
        )
      }}
    >
      {turningOff && name === "trading" ?
        (
          <Field name="stocks">
            <FieldLabel>Stocks</FieldLabel>
            <Input placeholder="NVDA, TSLA" className="sm:max-w-[320px]" />
            <FieldDescription>Empty: every stock stops.</FieldDescription>
          </Field>
        ) :
        null}
      <AdminReasonField
        label={turningOff ? `Why turn off ${label.toLowerCase()}?` : `Why turn ${label.toLowerCase()} back on?`}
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
        <Button type="submit" variant={turningOff ? "danger" : "primary"}>{turningOff ? "Turn off" : "Turn on"}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>{turningOff ? "Keep it on" : "Keep it off"}</Button>
      </div>
    </Form>
  )
}

/** The switches table in a state: loaded with some off, loading, or not loaded. */
export function SwitchesTable(
  { state = "ready", failing = false }: Readonly<{ state?: "ready" | "loading" | "error"; failing?: boolean }>
) {
  const [off, setOff] = useState<Readonly<Partial<Record<SwitchName, Off>>>>({
    trading: { stocks: ["NVDA", "TSLA"], reason: "Halted on Nasdaq", changedAt: "Wed 23 Dec, 09:31" }
  })
  const [asking, setAsking] = useState<SwitchName | null>(null)

  if (state === "error") return <LoadProblem what="the switches" onRetry={() => undefined} />
  if (state === "loading") {
    return (
      <div aria-busy className="grid gap-3 rounded-lg bg-white p-5 shadow-e2">
        {SWITCHES.map((each) => <SkeletonBlock key={each.name} className="h-8 w-full" />)}
      </div>
    )
  }

  const current = SWITCHES.find((each) => each.name === asking)

  return (
    <div className="grid grid-cols-1 gap-3">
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
            {SWITCHES.map((each) => {
              const turned = off[each.name]
              const scope = turned === undefined ?
                null :
                turned.stocks.length > 0 ?
                `Only ${turned.stocks.join(", ")}` :
                "Everything"
              return (
                <TableRow key={each.name}>
                  <TableCell className="pl-5 whitespace-normal">
                    <span className="font-[550]">{each.label}</span>
                    {turned === undefined ?
                      null :
                      <span className="block text-caption text-g-500 md:hidden">{scope}: {turned.reason}</span>}
                  </TableCell>
                  <TableCell>
                    {turned === undefined ?
                      <StatusPill tone="positive">On</StatusPill> :
                      <StatusPill tone="negative">Off</StatusPill>}
                  </TableCell>
                  <TableCell className="text-g-600 max-md:hidden">{scope ?? "Nothing"}</TableCell>
                  <TableCell className="min-w-[180px] whitespace-normal text-g-600 max-md:hidden">
                    {turned?.reason ?? "None"}
                    {turned === undefined ?
                      null :
                      <span className="block text-caption text-g-400">{turned.changedAt}</span>}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <Switch
                      checked={(turned === undefined) !== (asking === each.name)}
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
      {current === undefined ? null : (
        <TurnForm
          key={current.name}
          name={current.name}
          label={current.label}
          turningOff={off[current.name] === undefined}
          failing={failing}
          onDone={() => setAsking(null)}
          onTurn={(turned) => {
            const { [current.name]: _, ...rest } = off
            setOff(turned === null ? rest : { ...off, [current.name]: turned })
            setAsking(null)
          }}
        />
      )}
    </div>
  )
}
