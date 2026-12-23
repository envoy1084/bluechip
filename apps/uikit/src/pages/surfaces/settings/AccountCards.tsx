// The settings page's own cards: the danger zone over every agent (`SettingsScreen.tsx`, `RemoveAllAgents.tsx`) and
// the exports page (`ExportsScreen.tsx`, `ExportForm.tsx`). Every agent count, date and file is an example.
import { ExportRow } from "@bluechip/ui/bluechip/export-row"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldLabel } from "@bluechip/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useEffect, useState } from "react"
import { SignedChangeDialog } from "./SignedChange.tsx"

/** The kill switch over every agent: pause them all, or remove them all with one Face ID. */
export function DangerZone(
  { failing = false, foreign = false }: { readonly failing?: boolean; readonly foreign?: boolean }
) {
  const [paused, setPaused] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <SettingsSection title="Danger zone" description="These act on every agent at once." illustration="emergency-stop">
      <SettingsRow
        title="Pause all agents"
        description={failed ?
          "We couldn't reach bluechip just now. Try again." :
          paused ?
          "Every agent is paused. None of them can trade until you resume them." :
          "They stop right away. Nothing is sold. Resume them any time."}
      >
        <Button
          variant={paused ? "secondary" : "danger"}
          size="sm"
          onClick={() => {
            if (failing && !failed) {
              return setFailed(true)
            }
            setFailed(false)
            setPaused(!paused)
          }}
        >
          <Icon name={paused ? "play" : "pause"} size={14} />
          {paused ? "Resume all" : "Pause all"}
        </Button>
      </SettingsRow>
      <SettingsRow
        title="Remove all agents"
        description={foreign ?
          "Your account holds a session bluechip didn't make. If you didn't add it yourself, remove it here. Your stocks and cash stay in your account." :
          "They can never trade again. Your stocks and cash stay in your account."}
      >
        <SignedChangeDialog
          trigger={<Button variant="danger" size="sm" />}
          triggerLabel={
            <>
              <Icon name="trash" size={14} />Remove all
            </>
          }
          words={{
            danger: true,
            keep: "Keep them",
            title: "Remove all 2 agents?",
            description:
              "One Face ID takes back every agent's key, so none of them can ever trade again, and deletes their automations. Your stocks and cash stay where they are.",
            action: "Remove with Face ID",
            pending: "Removing your agents",
            done: "Every agent is removed",
            doneDescription: "None of them can trade again. Make a new one any time.",
            failed: "Your agents weren't removed"
          }}
        />
      </SettingsRow>
    </SettingsSection>
  )
}

const CSV = "data:text/csv;charset=utf-8,date,stock,side,amount%0A2026-11-30,NVDA,buy,50.00%0A"

export type ExportState = "building" | "ready" | "failed" | "ranOut" | "loading" | "none"

/** An export on its way: building for a moment, then ready to download; a failed one or a run-out link asks again. */
function ExportExample({ initial }: { readonly initial: "building" | "ready" | "failed" | "ranOut" }) {
  const [status, setStatus] = useState(initial === "ranOut" ? "ready" : initial)
  const [ranOut, setRanOut] = useState(initial === "ranOut")

  useEffect(() => {
    if (status !== "building") return
    const timer = setTimeout(() => setStatus("ready"), 1600)
    return () => clearTimeout(timer)
  }, [status])

  return (
    <ExportRow
      kind="trades"
      format="csv"
      status={status}
      requestedAt="today at 09:41"
      {...(ranOut ? {} : { href: CSV, expiresOn: "7 December" })}
      onRetry={() => {
        setRanOut(false)
        setStatus("building")
      }}
    />
  )
}

/** Your exports' list, in a state: a file, two rows loading, or none yet. */
export function ExportsList({ state }: { readonly state: ExportState }) {
  return (
    <SettingsSection title="Your exports">
      {state === "none" ?
        (
          <IllustratedEmpty illustration="receipt" size={96} variant="plain" compact title="No exports yet">
            Ask for one above. It shows here with its download link.
          </IllustratedEmpty>
        ) :
        (
          <div className="divide-y divide-g-100">
            {state === "loading" ?
              (
                <>
                  <ExportRow state="loading" />
                  <ExportRow state="loading" />
                </>
              ) :
              <ExportExample initial={state} />}
          </div>
        )}
    </SettingsSection>
  )
}

const KINDS = [
  { value: "trades", label: "Trades, with their costs" },
  { value: "transfers", label: "Money in and out" },
  { value: "realisedPnl", label: "Realised profit and loss" },
  { value: "audit", label: "Audit log" }
]

const FORMATS = [{ value: "csv", label: "CSV, for a spreadsheet" }, { value: "json", label: "JSON" }]

const YEARS = [{ value: "2026", label: "2026" }, { value: "2025", label: "2025" }]

/** Asking for an export: what it holds, its format, and for realised profit, the tax year. */
export function ExportForm({ failing = false }: { readonly failing?: boolean }) {
  const [kind, setKind] = useState("trades")
  const [format, setFormat] = useState("csv")
  const [year, setYear] = useState("2025")
  const [problem, setProblem] = useState(false)
  const byYear = kind === "realisedPnl"

  return (
    <SettingsSection
      title="Ask for an export"
      description="Your history as a file. It's built in a moment and can be downloaded for 7 days."
      illustration="receipt"
    >
      <form
        aria-label="Ask for an export"
        className="grid gap-4 py-4"
        onSubmit={(event) => {
          event.preventDefault()
          setProblem(failing)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel>What</FieldLabel>
            <Select items={KINDS} value={kind} onValueChange={(next) => next !== null && setKind(next)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>Format</FieldLabel>
            <Select items={FORMATS} value={format} onValueChange={(next) => next !== null && setFormat(next)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FORMATS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>Tax year</FieldLabel>
            <Select
              items={YEARS}
              value={byYear ? year : null}
              disabled={!byYear}
              onValueChange={(next) => next !== null && setYear(next)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Realised profit only" />
              </SelectTrigger>
              <SelectContent>
                {YEARS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          <Icon name="download" size={14} />Ask for it
        </Button>
      </form>
      {problem ?
        (
          <p role="alert" className="pb-4 text-label text-loss">
            We couldn't ask for that export. Nothing was made, so try again.
          </p>
        ) :
        null}
    </SettingsSection>
  )
}
