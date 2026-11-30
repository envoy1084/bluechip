// The new agent flow's second and third steps (`features/agents/components/new/PoliciesStep.tsx`, `ReviewStep.tsx`):
// its rules, then its name, the automations it comes with, the worst it could do, and Face ID to lock it. The app
// reads the rules back beside them as the agent at a glance (`agent-glance`) and a rebalancer's mix bar (`mix-bar`);
// the kit leaves both out.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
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
import { faceId } from "../agents/frame.tsx"
import { TEMPLATE_AUTOMATIONS } from "./examples.ts"
import { RulesForm } from "./RulesForm.tsx"
import { StepFoot } from "./TemplateStep.tsx"

/** Step two: its rules, picked and set; what's missing is said once you try to go on. */
export function RulesStep({ tried = false, onBack, onReview }: {
  readonly tried?: boolean
  readonly onBack?: () => void
  readonly onReview?: () => void
}) {
  return (
    <div className="grid items-start gap-[18px]">
      <RulesForm showProblems={tried} />
      <StepFoot>
        <Button variant="ghost" onClick={onBack}>
          <Icon name="arrow-left" size={16} />Back
        </Button>
        <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
          {tried
            ? <span role="alert" className="text-label-sm font-medium text-loss">Fix what's marked to review it.</span>
            : null}
          <Button onClick={onReview}>
            Review<Icon name="arrow-right" size={16} />
          </Button>
        </span>
      </StepFoot>
    </div>
  )
}

/** The most it could do on its worst day, from its policies, its money cap first. */
export function WorstCase() {
  return (
    <WorstCaseCard>
      On its worst day, this agent could spend at most <b>$250</b> on buys, up to <b>$100</b> a trade, in at most{" "}
      <b>12 trades</b>, only in Nvidia, Apple, Microsoft and AMD. It can never move money out of your account.
    </WorstCaseCard>
  )
}

/** How long it runs, when it asks you, and that you can pause it. */
export function Facts() {
  return (
    <OrderPreview>
      <OrderPreviewRow label="Runs for">90 days, until 28 Feb</OrderPreviewRow>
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

/** What keeps the review from locking, as the app says it. */
export type ReviewProblem = "none" | "name" | "rules" | "checkFailed" | "faceId"

/** Step three: its name, its automations, the worst it could do, how long it runs, then Face ID to lock it. */
export function ReviewStep(
  { problem = "none", onBack }: { readonly problem?: ReviewProblem; readonly onBack?: () => void }
) {
  const nameId = useId()
  const [name, setName] = useState(problem === "name" ? "" : "Nimbus")
  const nameProblem = name.trim() === "" ? "Give it a name." : undefined
  const ready = nameProblem === undefined && problem !== "rules" && problem !== "checkFailed"

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-3">
        <div className="overflow-hidden rounded-lg bg-white shadow-e2">
          <div className="grid gap-1.5 px-[18px] py-4">
            <label htmlFor={nameId} className="text-label-sm font-semibold text-g-500">Name</label>
            <div className="flex items-center gap-3">
              <AgentAvatar agentId={name || "nimbus"} size="lg" />
              <Input
                id={nameId}
                value={name}
                maxLength={40}
                autoComplete="off"
                aria-invalid={nameProblem === undefined ? undefined : true}
                onChange={(event) => setName(event.currentTarget.value)}
                className="min-w-0 flex-1 text-[16px] font-semibold"
              />
            </div>
            <p className={cn("text-label-sm text-g-500", nameProblem !== undefined && "font-medium text-loss")}>
              {nameProblem ?? "Stock picker, runs for 90 days once locked."}
            </p>
          </div>
        </div>
        <TemplateAutomations />
        <div className="flex flex-wrap items-center gap-2 px-0.5">
          <Button variant="ghost" size="sm">
            <Icon name="plus" size={14} />Save as template
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 gap-3">
        <WorstCase />
        <Facts />
        {problem === "checkFailed" ?
          (
            <Alert variant="destructive">
              <AlertDescription>
                We couldn't check these rules just now.{" "}
                <button type="button" className="font-semibold underline">Try again</button>
              </AlertDescription>
            </Alert>
          ) :
          null}
        {problem === "rules" ?
          (
            <Alert variant="destructive">
              <AlertTitle>These rules can't be locked yet</AlertTitle>
              <AlertDescription>
                <ul className="grid gap-1">
                  <li>Trade size: Can't be more than the daily budget ($250).</li>
                </ul>
              </AlertDescription>
            </Alert>
          ) :
          null}
        {problem === "faceId" ?
          (
            <Alert variant="destructive">
              <AlertDescription>You cancelled Face ID. Nothing was sent.</AlertDescription>
            </Alert>
          ) :
          null}
      </div>

      <StepFoot className="lg:col-span-2">
        <Button variant="ghost" onClick={onBack}>
          <Icon name="arrow-left" size={16} />Back to rules
        </Button>
        <PasskeyButton disabled={!ready} doneLabel="Sent" onAuthenticate={faceId}>
          Lock these rules with Face ID
        </PasskeyButton>
      </StepFoot>
    </div>
  )
}
