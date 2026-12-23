// The new agent's review (`features/agents/components/new/ReviewStep.tsx`, `review/`): its name, the automations its
// template comes with, the worst it could do, how long it runs, what keeps it from being locked, and Face ID.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { PolicyGroup } from "@bluechip/ui/bluechip/policy-row"
import { WorstCaseCard } from "@bluechip/ui/bluechip/worst-case-card"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { useId, useState } from "react"
import { faceId } from "../agents/faceId.ts"
import { TEMPLATE_AUTOMATIONS } from "./examples.ts"

/** Its name with its avatar and the name it gets once locked; a saved draft keeps its name. */
export function NameCard({ saved = false }: { readonly saved?: boolean }) {
  const id = useId()
  const [name, setName] = useState("Momentum")

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-e2">
      <div className="grid gap-1.5 px-[18px] py-4">
        <label htmlFor={id} className="text-label-sm font-semibold text-g-500">Name</label>
        <div className="flex items-center gap-3">
          <AgentAvatar seed="agt_momentum" size="lg" />
          <Input
            id={id}
            value={name}
            autoComplete="off"
            disabled={saved}
            onChange={(event) => setName(event.currentTarget.value)}
            className="min-w-0 flex-1 text-[16px] font-semibold"
          />
        </div>
        {saved ?
          <p className="text-label-sm text-g-500">Saved with its draft. Edit the rules to change it.</p> :
          null}
        <p className="flex max-w-full min-w-0 items-center gap-1 text-label-sm text-g-500">
          <span className="shrink-0">It'll be</span>
          <EnsName name="momentum.alice.bchip.eth" className="font-medium text-g-700" />
          {saved ? null : (
            <Button variant="ghost" size="sm" className="ml-0.5 h-6 shrink-0 px-1.5">
              <Icon name="edit" size={13} />Edit
            </Button>
          )}
        </p>
      </div>
    </div>
  )
}

/** The most it could do on its worst day, from its rules, its money cap first. */
export function WorstCase({ onlySells = false }: { readonly onlySells?: boolean }) {
  return (
    <WorstCaseCard>
      {onlySells ?
        (
          <>
            On its worst day, this agent could sell up to <b>$100</b> at once, in at most{" "}
            <b>12 trades</b>, only in Apple and Tesla. In a week it can lose at most <b>$20</b>{" "}
            to prices. It never buys, and it can never move money out of your account.
          </>
        ) :
        (
          <>
            On its worst day, this agent could spend at most <b>$250</b> on buys, up to <b>$100</b> at once, in at most
            {" "}
            <b>12 trades</b>, only in Nvidia, Apple, Microsoft and AMD. In a week it can lose at most <b>$20</b>{" "}
            to prices. It can never move money out of your account.
          </>
        )}
    </WorstCaseCard>
  )
}

/** How long it runs, when it asks you, and that you can pause it. */
export function Facts() {
  return (
    <OrderPreview>
      <OrderPreviewRow label="Runs for">90 days, until 23 Mar</OrderPreviewRow>
      <OrderPreviewRow label="Asks you">Before trades over $100</OrderPreviewRow>
      <OrderPreviewRow label="You can">Pause it any time, instantly</OrderPreviewRow>
    </OrderPreview>
  )
}

/** The automations its template comes with: each in a sentence, kept with its switch, changed in the editor. */
export function TemplateAutomations() {
  const [kept, setKept] = useState<ReadonlyArray<boolean>>(TEMPLATE_AUTOMATIONS.map((automation) => automation.kept))

  return (
    <PolicyGroup
      title="Automations"
      media={<Illustration name="bolt" size={40} className="shrink-0" />}
      description="It comes with these. They start once it's live, and you can change them any time."
    >
      <ul>
        {TEMPLATE_AUTOMATIONS.map((automation, index) => (
          <li
            key={automation.name}
            className="flex items-center gap-3 border-b border-g-100 px-[18px] py-3.5 last:border-b-0"
          >
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className={cn("text-[14px] font-semibold text-ink", !kept[index] && "font-medium text-g-500")}>
                {automation.name}
              </span>
              <span className="text-label text-g-500">{automation.sentence}</span>
            </span>
            <Button variant="ghost" size="sm" disabled={!kept[index]} aria-label={`Change ${automation.name}`}>
              <Icon name="edit" size={14} />Change
            </Button>
            <Switch
              checked={kept[index] ?? false}
              aria-label={`Keep ${automation.name}`}
              onCheckedChange={(on) => setKept((now) => now.map((was, at) => at === index ? on : was))}
            />
          </li>
        ))}
      </ul>
    </PolicyGroup>
  )
}

/** What the check said against locking: that it couldn't check, with try again, or each problem. */
export type Check = "passed" | "problems" | "failed"

function CheckAlerts({ check }: { readonly check: Check }) {
  if (check === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          We couldn't check these rules just now.{" "}
          <button type="button" className="font-semibold underline">Try again</button>
        </AlertDescription>
      </Alert>
    )
  }
  if (check === "passed") return null

  return (
    <Alert variant="destructive">
      <AlertTitle>These rules can't be locked yet</AlertTitle>
      <AlertDescription>
        <ul className="grid gap-1">
          <li>Most at once: Can't be more than the most a day ($250).</li>
          <li>Can trade: Pick at least one stock.</li>
        </ul>
      </AlertDescription>
    </Alert>
  )
}

/** The review's side column: the worst it could do, its facts, what blocks it, and the lock right under them. */
export function LockColumn({ check, onlySells = false }: { readonly check: Check; readonly onlySells?: boolean }) {
  return (
    <div className="grid min-w-0 gap-3">
      <WorstCase onlySells={onlySells} />
      <Facts />
      <CheckAlerts check={check} />
      <PasskeyButton
        disabled={check !== "passed"}
        doneLabel="Sent"
        errorMessage={null}
        resetAfter={800}
        className="w-full"
        onAuthenticate={faceId}
      >
        Lock these rules with Face ID
      </PasskeyButton>
      <Button variant="ghost" className="w-full">
        <Icon name="arrow-left" size={16} />Back to rules
      </Button>
    </div>
  )
}
