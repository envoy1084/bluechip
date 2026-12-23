// After Face ID (`features/agents/components/new/LockStep.tsx`, `DoneStep.tsx`): Base takes the lock, then the agent is
// live, or the lock didn't land and Face ID tries again.
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { ButterflyAssemble } from "@bluechip/ui/motion/butterfly-assemble"
import { faceId } from "../agents/faceId.ts"
import { CAN_NOW, TEMPLATE_AUTOMATIONS } from "./examples.ts"

/** Where the lock is: on its way, landed, not taken, or its draft removed meanwhile. */
export type Landing = "sending" | "landed" | "landedNoCash" | "failed" | "removed"

/** The new agent, live: its butterfly, how long its rules are locked, what it can do now, and where to go next. */
function DoneStep({ noCash = false }: { readonly noCash?: boolean }) {
  return (
    <div className="mx-auto grid w-full max-w-[480px] rounded-lg bg-white px-6 pt-6 pb-7 shadow-e2">
      <Outcome
        tone="success"
        size="page"
        media={<ButterflyAssemble seed="agt_nimbus" label="Nimbus's butterfly" className="h-[132px] w-[180px]" />}
        title="Nimbus is live"
        description="Locked with Face ID until 28 Feb. Pause it any time."
        actions={
          <>
            <Button variant="secondary" className="min-w-[150px] flex-1">See all agents</Button>
            <Button variant={noCash ? "secondary" : "primary"} className="min-w-[150px] flex-1">
              Go to Nimbus<Icon name="arrow-right" size={16} />
            </Button>
            {noCash ?
              (
                <Button className="min-w-[150px] flex-1">
                  <Icon name="plus" size={16} />Add cash
                </Button>
              ) :
              null}
          </>
        }
      >
        <ul aria-label="It can" className="grid gap-1.5 rounded-[12px] px-3.5 py-3 surface-well">
          {CAN_NOW.map((line) => (
            <li key={line} className="grid grid-cols-[18px_minmax(0,1fr)] gap-1.5 text-[13.5px] text-g-800">
              <Icon name="check" size={14} className="mt-[3px] text-gain" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <ul aria-label="Its automations" className="grid gap-1.5 rounded-[12px] px-3.5 py-3 surface-well">
          <li className="grid grid-cols-[18px_minmax(0,1fr)] gap-1.5 text-[13.5px] text-g-800">
            <Icon name="zap" size={14} className="mt-[3px] text-blue" />
            <span className="grid gap-0.5">
              <a href="#lock-outcome" className="font-medium text-ink hover:text-blue">
                {TEMPLATE_AUTOMATIONS[0].name}
              </a>
              <span className="text-label-sm text-g-500">{TEMPLATE_AUTOMATIONS[0].sentence}</span>
            </span>
          </li>
        </ul>
        {noCash
          ? <p className="text-center text-label-sm text-g-500">It needs cash in your account to trade.</p>
          : null}
      </Outcome>
    </div>
  )
}

/** The step after Face ID in one of its landings. */
export function LockStep({ landing, onRetry }: { readonly landing: Landing; readonly onRetry?: () => void }) {
  if (landing === "landed" || landing === "landedNoCash") return <DoneStep noCash={landing === "landedNoCash"} />

  return (
    <div className="mx-auto w-full max-w-[460px] rounded-lg bg-white px-6 py-7 shadow-e2">
      {landing === "sending" ?
        (
          <Outcome
            tone="pending"
            size="page"
            title="Locking Nimbus's rules"
            description="Confirming on Base, usually a few seconds. Once locked, every trade it makes is checked against them."
          />
        ) :
        landing === "removed" ?
        (
          <Outcome
            tone="failure"
            size="page"
            title="Nimbus's rules weren't locked"
            description="This draft was removed, so there's nothing to lock."
            actions={<ButtonLink variant="secondary" href="#lock-outcome">See your agents</ButtonLink>}
          />
        ) :
        (
          <Outcome
            tone="failure"
            size="page"
            title="Nimbus's rules weren't locked"
            description="Base turned the lock down, so nothing changed. Nimbus is saved as a draft until you lock it."
            actions={
              <PasskeyButton
                size="lg"
                doneLabel="Sent"
                errorMessage={null}
                resetAfter={500}
                onAuthenticate={() =>
                  faceId().then(() => {
                    setTimeout(() => onRetry?.(), 500)
                  })}
                className="w-full max-w-[340px]"
              >
                Lock again with Face ID
              </PasskeyButton>
            }
          />
        )}
    </div>
  )
}
