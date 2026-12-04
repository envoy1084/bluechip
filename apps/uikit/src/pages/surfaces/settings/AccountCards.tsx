// The settings page's own cards: the danger zone over every agent, and an export on its way.
import { ExportRow } from "@bluechip/ui/bluechip/export-row"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useEffect, useState } from "react"
import { ConfirmDialog } from "../account-frames/ConfirmDialog.tsx"
import { faceId } from "../account-frames/faceId.ts"

/** The kill switch over every agent: pause them all, or remove them all with one Face ID. */
export function DangerZone() {
  const [paused, setPaused] = useState(false)
  return (
    <SettingsSection title="Danger zone" description="These act on every agent at once." illustration="emergency-stop">
      <SettingsRow
        title="Pause all agents"
        description={paused ? "Every agent is paused until you resume them." : "They stop right away. Nothing is sold."}
      >
        <Button
          variant={paused ? "secondary" : "danger"}
          size="sm"
          onClick={() =>
            setPaused(!paused)}
        >
          <Icon name={paused ? "play" : "pause"} size={14} />
          {paused ? "Resume all" : "Pause all"}
        </Button>
      </SettingsRow>
      <SettingsRow title="Remove all agents" description="Your stocks and cash stay in your account.">
        <ConfirmDialog
          trigger={<Button variant="danger" size="sm" />}
          triggerLabel={
            <>
              <Icon name="trash" size={14} />Remove all
            </>
          }
          title="Remove all 2 agents?"
          consequence="None of them can trade again, and their automations are deleted."
          keepLabel="Keep them"
          action={{ _tag: "faceId", label: "Remove with Face ID", onAuthenticate: faceId }}
        />
      </SettingsRow>
    </SettingsSection>
  )
}

const CSV = "data:text/csv;charset=utf-8,date,stock,side,amount%0A2026-11-30,NVDA,buy,50.00%0A"

/** An export on its way: building for a moment, then ready to download; a failed one or a run-out link asks again. */
export function ExportExample({ initial }: { readonly initial: "building" | "ready" | "failed" | "ranOut" }) {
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
