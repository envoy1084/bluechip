// The approvals page's sections: the approval card, the bell and its sheet, a trade's status, what its rules decided,
// and your own trade from chat.
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeApprovalCard } from "@bluechip/ui/bluechip/trade-approval-card"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { faceId } from "../agents/faceId.ts"
import { Decided } from "../agents/parts.tsx"
import { type ApprovalFlow, ApprovalRequest } from "./ApprovalRequest.tsx"
import { ApprovalsBell } from "./ApprovalsBell.tsx"
import { INTENT_STATUS, KEEL_PLAN, NIMBUS_BUY } from "./examples.ts"

const FLOWS: ReadonlyArray<readonly [string, ApprovalFlow]> = [
  ["Waiting", "waiting"],
  ["Cancelled", "cancelled"],
  ["Changed", "failed"],
  ["Filled", "filled"]
]

export function ApprovalRequestSection() {
  return (
    <KitSection
      name="Approval request"
      purpose="An agent's trade waiting for your Face ID."
      source="@bluechip/ui/bluechip/outcome"
      usedIn={["intents", "agents", "assistant"]}
    >
      <StateSwitch
        states={[
          ...FLOWS.map(([label, flow]) => ({
            label,
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest key={flow} approval={NIMBUS_BUY} flow={flow} />
              </InContext>
            )
          })),
          {
            label: "A plan",
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest approval={KEEL_PLAN} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="Copy" copy={["Title from the agent: “Nimbus wants to buy $150 of Nvidia”."]} />
    </KitSection>
  )
}

export function ApprovalsBellSection() {
  return (
    <KitSection
      name="Approvals bell"
      purpose="A count in the top bar; it opens the sheet."
      source="@bluechip/ui/components/sheet"
      usedIn={["intents", "layout"]}
    >
      <InContext className="flex items-center gap-6">
        <ApprovalsBell count={2} />
        <ApprovalsBell count={0} />
      </InContext>
      <UsageNote when="Copy" copy={["“2 trades wait for your approval”, or “Nothing waits for your approval”."]} />
    </KitSection>
  )
}

export function IntentStatusSection() {
  return (
    <KitSection
      name="Intent status"
      purpose="Where a trade stands, in one word."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["intents", "agents", "activity", "automations", "assistant"]}
    >
      <InContext className="flex flex-wrap gap-2">
        {INTENT_STATUS.map((status) => <StatusPill key={status.status} tone={status.tone}>{status.label}</StatusPill>)}
      </InContext>
      <UsageNote when="Copy" copy={["Not decided in time: “Timed out”."]} />
    </KitSection>
  )
}

export function DecisionLineSection() {
  return (
    <KitSection
      name="Decision line"
      purpose="What its rules decided, in a sentence."
      source="@bluechip/ui/bluechip/waiting-note"
      usedIn={["intents", "agents", "automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Decided",
            render: () => (
              <InContext className="grid gap-2.5">
                <Decided icon="check-circle" tone="gain">Within its rules, so it sends it itself.</Decided>
                <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided>
                <Decided icon="stop-sign" tone="loss">Fair price: the pool is 1.4% from Chainlink's price.</Decided>
              </InContext>
            )
          },
          {
            label: "Waiting",
            render: () => (
              <InContext className="grid max-w-[460px] gap-2.5">
                <WaitingNote reason="cash" retryAt="14:35" />
                <WaitingNote reason="prices" retryAt="14:30" />
                <WaitingNote reason="dayEnding" retryAt="01:00" />
              </InContext>
            )
          },
          {
            label: "Refused by the plan",
            render: () => (
              <InContext className="max-w-[460px]">
                <LimitNotice
                  title="No more agent trades today"
                  resetsAt="01:00"
                  action={<Button variant="secondary" size="xs">See your plan</Button>}
                >
                  You've used your plan's 20 agent trades today.
                </LimitNotice>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[["reason", "WaitingNote: cash, shares, chain, limit, approval, prices, gas, dayEnding."], [
          "resetsAt",
          "LimitNotice: when the plan's limit frees up."
        ]]}
        copy={["Beside a Blocked pill, name only the rule and why."]}
      />
    </KitSection>
  )
}

export function TradeApprovalCardSection() {
  return (
    <KitSection
      name="Trade approval card"
      purpose="Your own trade from chat, ready for Face ID."
      source="@bluechip/ui/bluechip/trade-approval-card"
      usedIn={["assistant"]}
    >
      <StateSwitch
        states={[
          {
            label: "Ready",
            render: () => (
              <InContext className="max-w-[480px]">
                <ApprovalCard />
              </InContext>
            )
          },
          {
            label: "Market closed",
            render: () => (
              <InContext className="max-w-[480px]">
                <ApprovalCard
                  warnings={["The market is closed, so prices are paused. It trades at the pool's price."]}
                />
              </InContext>
            )
          },
          {
            label: "First trade",
            render: () => (
              <InContext className="max-w-[480px]">
                <ApprovalCard setsUpAccount />
              </InContext>
            )
          },
          {
            label: "Didn't go",
            render: () => (
              <InContext className="max-w-[480px]">
                <ApprovalCard problem="Your buy didn't go through. Nothing was bought." />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote when="Copy" copy={["The button names the trade: “Buy with Face ID”."]} />
    </KitSection>
  )
}

function ApprovalCard({ warnings, setsUpAccount = false, problem = null }: {
  readonly warnings?: ReadonlyArray<string>
  readonly setsUpAccount?: boolean
  readonly problem?: string | null
}) {
  return (
    <TradeApprovalCard
      title="Buy $50 of Apple"
      detail="At the pool's price now, checked against Chainlink's"
      preview={
        <OrderPreview>
          <OrderPreviewRow label="Buy">
            <TickerChip symbol="AAPL" size="sm" />Apple
          </OrderPreviewRow>
          <OrderPreviewRow label="You pay">$50.00</OrderPreviewRow>
          <OrderPreviewRow label="Price">$190.62 a share</OrderPreviewRow>
          <OrderPreviewRow label="You get about">0.26 shares</OrderPreviewRow>
          <OrderPreviewRow label="Fair price check">
            <FairPriceCheck>Within 1%</FairPriceCheck>
          </OrderPreviewRow>
          <OrderPreviewRow label="At least, after 0.5% slippage">0.2610 shares</OrderPreviewRow>
        </OrderPreview>
      }
      reason="Apple is under its target in your mix after Tuesday's sale."
      {...(warnings === undefined ? {} : { warnings })}
      setsUpAccount={setsUpAccount}
      problem={problem}
      action={<PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Buy with Face ID</PasskeyButton>}
    />
  )
}
