import { Button } from "@bluechip/ui/components/button"
import { ButtonGroup, ButtonGroupText } from "@bluechip/ui/components/button-group"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { ButtonCheck } from "@bluechip/ui/motion/button-check"
import { useEffect, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const VARIANTS = [
  ["Primary", "primary", "Buy with Face ID"],
  ["Secondary", "secondary", "Review withdrawal"],
  ["Outline", "outline", "See all stocks"],
  ["Ghost", "ghost", "Cancel"],
  ["Danger", "danger", "Pause all agents"],
  ["Destructive", "destructive", "Remove agent"],
  ["Link", "link", "See all activity"]
] as const

const STEPS = ["Withdraw with Face ID", "Waiting for Face ID…", "Sending…", "Sent"] as const

// Press it: Face ID, then sending, then done, then back to the start, as the withdrawal's button does.
function WithdrawButton() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (step === 0) return
    const timer = setTimeout(() => setStep((current) => (current + 1) % STEPS.length), step === 3 ? 1800 : 900)
    return () => clearTimeout(timer)
  }, [step])

  return (
    <Button
      size="lg"
      haptic="success"
      aria-busy={step === 1 || step === 2 || undefined}
      onClick={() => step === 0 && setStep(1)}
    >
      {step === 3 ? <ButtonCheck /> : <Icon name="face-id" size={18} />}
      <TextMorph>{STEPS[step]}</TextMorph>
    </Button>
  )
}

export function ButtonSection() {
  return (
    <KitSection
      name="Button"
      purpose="Does something when pressed."
      source="@bluechip/ui/components/button"
      usedIn={["every feature"]}
    >
      <InContext frame="sheet">
        <div className="grid gap-3">
          <b className="text-title-3 font-semibold">Withdraw $150.00</b>
          <p className="text-body-sm text-g-600">To 0x12ab…9f3e on Base. You confirm it with Face ID.</p>
          <div className="grid gap-2 pt-2">
            <WithdrawButton />
            <Button variant="ghost">Change amount or address</Button>
          </div>
        </div>
      </InContext>
      <StateSwitch
        label="Variant"
        states={VARIANTS.map(([label, variant, text]) => ({
          label,
          render: () => (
            <InContext className="flex flex-wrap items-center gap-3">
              <Button variant={variant}>{text}</Button>
              <Button variant={variant} size="sm">{text}</Button>
              <Button variant={variant} loading>{text}</Button>
              <Button variant={variant} disabled>{text}</Button>
            </InContext>
          )
        }))}
      />
      <StateSwitch
        label="Size"
        states={[
          {
            label: "Text sizes",
            render: () => (
              <InContext className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="xs">Max</Button>
                <Button variant="secondary" size="sm">Show older trades</Button>
                <Button variant="secondary">Review withdrawal</Button>
                <Button size="lg">Buy with Face ID</Button>
              </InContext>
            )
          },
          {
            label: "Icon only",
            render: () => (
              <InContext className="flex flex-wrap items-center gap-3">
                <Button variant="ghost" size="icon-sm" aria-label="More">
                  <Icon name="more" />
                </Button>
                <Button variant="secondary" size="icon" aria-label="Copy address">
                  <Icon name="copy" />
                </Button>
                <Button size="icon-lg" aria-label="Send">
                  <Icon name="arrow-up" />
                </Button>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="One primary per screen; links are ButtonLink."
        props={[
          [
            "variant",
            "primary (default), secondary, outline, ghost, danger (quiet red), destructive (solid red, only to confirm an irreversible step), link."
          ],
          ["size", "xs, sm, md (default), lg for the sheet's main action; icon, icon-sm, icon-lg with an aria-label."],
          ["loading", "Spinner in place, same width, presses blocked. Use it while Base or the server works."],
          ["haptic", "tap, success, nudge or error on phones: success for the press that finishes something."]
        ]}
        copy={[
          "A verb and its object: “Withdraw with Face ID”, “Pause all agents”, “Show older trades”.",
          "Say Face ID on the button that asks for it."
        ]}
      />
    </KitSection>
  )
}

export function ButtonGroupSection() {
  const [amount, setAmount] = useState(250)
  const step = (by: number) => setAmount((value) => Math.min(1000, Math.max(25, value + by)))

  return (
    <KitSection
      name="Button group"
      purpose="Related buttons joined as one control. Not in the web app yet."
      source="@bluechip/ui/components/button-group"
      usedIn={[]}
    >
      <InContext className="flex flex-wrap items-start gap-x-10 gap-y-6">
        <ButtonGroup aria-label="Agent actions">
          <Button variant="secondary" size="sm">
            <Icon name="edit" />Edit
          </Button>
          <Button variant="secondary" size="sm">
            <Icon name="pause" />Pause
          </Button>
          <Button variant="secondary" size="sm">
            <Icon name="share" />Share
          </Button>
        </ButtonGroup>
        <ButtonGroup aria-label="Most at once">
          <Button variant="secondary" size="icon" aria-label="$25 less" onClick={() => step(-25)}>
            <Icon name="minus" />
          </Button>
          <ButtonGroupText aria-live="polite" className="tabular-nums">
            {formatMoney(amount)}
          </ButtonGroupText>
          <Button variant="secondary" size="icon" aria-label="$25 more" onClick={() => step(25)}>
            <Icon name="plus" />
          </Button>
        </ButtonGroup>
        <ButtonGroup orientation="vertical" aria-label="Sort holdings">
          <Button variant="secondary" size="sm">By value</Button>
          <Button variant="secondary" size="sm">By change</Button>
          <Button variant="secondary" size="sm">A to Z</Button>
        </ButtonGroup>
      </InContext>
      <UsageNote
        when="Two to four actions on one thing."
        props={[
          ["orientation", "horizontal (default) or vertical."],
          ["ButtonGroupText", "A value or a label inside the group, like a stepper's amount."]
        ]}
      />
    </KitSection>
  )
}
