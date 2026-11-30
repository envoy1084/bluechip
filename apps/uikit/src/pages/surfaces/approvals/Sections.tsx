// The approvals page's sections: the screen whole, then the approval card, the bell and its sheet, a trade's status,
// what its policies decided, a trade by its id, and your own trade from chat.
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeApprovalCard } from "@bluechip/ui/bluechip/trade-approval-card"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { faceId } from "../agents/frame.tsx"
import { PageAndPhone } from "../agents/PageAndPhone.tsx"
import { Decided } from "../agents/parts.tsx"
import { type ApprovalFlow, ApprovalRequest } from "./ApprovalRequest.tsx"
import { ApprovalsBell, ApprovalsScreen, type ApprovalsState } from "./ApprovalsScreen.tsx"
import { INTENT_STATUS, KEEL_PLAN, NIMBUS_BUY } from "./examples.ts"

const SCREEN: ReadonlyArray<readonly [string, ApprovalsState]> = [
  ["Waiting", "waiting"],
  ["Just approved", "approved"],
  ["Just declined", "declined"],
  ["All clear", "empty"],
  ["Loading", "loading"],
  ["Didn't load", "error"]
]

export function ScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Agents' trades over their largest trade, waiting for your Face ID, newest first. One you approve or decline stays until you press Done, so you can watch it land."
      source="apps/web/src/features/intents/screens/ApprovalsScreen.tsx"
      usedIn={["intents"]}
    >
      <StateSwitch
        label="Approvals state"
        states={SCREEN.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <ApprovalsScreen state={state} phone={phone} />} />
        }))}
      />
      <UsageNote
        when="The approvals page, the top bar's sheet, and an agent's page all show the same list. Nothing an agent asks over its limit is sent until you approve it here."
        copy={[
          "Count it the same way everywhere: “1 trade waits for your approval”, “Nothing waits for your approval”."
        ]}
      />
    </KitSection>
  )
}

const FLOWS: ReadonlyArray<readonly [string, ApprovalFlow]> = [
  ["Waiting", "waiting"],
  ["Waiting for Face ID", "signing"],
  ["Face ID cancelled", "cancelled"],
  ["Changed meanwhile", "failed"],
  ["Sending", "sending"],
  ["Filled", "filled"],
  ["Declined", "declined"]
]

export function ApprovalRequestSection() {
  return (
    <KitSection
      name="Approval request"
      purpose="An agent's trade waiting for you: who asks and what, every trade one Face ID sends (what each gets at today's price, its step in a plan), why it needs you, when the approval runs out, then Approve with Face ID or Decline."
      source="@bluechip/ui/bluechip/agent-avatar + outcome + status-pill"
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
            label: "A plan of three",
            render: () => (
              <InContext className="max-w-[640px]">
                <ApprovalRequest approval={KEEL_PLAN} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="On the approvals page and in its sheet; the same body sits in a chat's trade card. A Face ID you close is a quiet note, and the approval waits on."
        copy={["The title says it from the agent: “Nimbus wants to buy $150 of Nvidia”, then “You approved: …”."]}
      />
    </KitSection>
  )
}

export function ApprovalsBellSection() {
  return (
    <KitSection
      name="Approvals bell"
      purpose="The top bar's approvals: a quiet icon while nothing waits, a blue count once trades wait for you. It opens them in a sheet, from any page."
      source="@bluechip/ui/components/sheet"
      usedIn={["intents", "layout"]}
    >
      <InContext className="flex items-center gap-6">
        <ApprovalsBell count={2} />
        <ApprovalsBell count={0} />
      </InContext>
      <UsageNote when="Beside the notifications in every signed-in page's top bar. A link, a notification or a push opens the sheet on any page; it opens on its title, never on Decline." />
    </KitSection>
  )
}

export function IntentStatusSection() {
  return (
    <KitSection
      name="Intent status"
      purpose="Where a trade stands, in the words every screen and chat card uses: one label and one tone per status."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["intents", "agents", "activity", "automations", "assistant"]}
    >
      <InContext className="flex flex-wrap gap-2">
        {INTENT_STATUS.map((status) => <StatusPill key={status.status} tone={status.tone}>{status.label}</StatusPill>)}
      </InContext>
      <UsageNote
        when="Beside a trade's line wherever it's listed. A trade waiting for you shows its Review button instead of a pill."
        copy={["A trade nobody decided in time “Timed out”; an agent's session “Ran out”."]}
      />
    </KitSection>
  )
}

export function DecisionLineSection() {
  return (
    <KitSection
      name="Decision line"
      purpose="What the agent's policies decided, in a sentence with its icon: sent within its policies, over its limit so it needs you, asks you first, blocked by a policy, or waiting until a time."
      source="@bluechip/ui/icons/icon"
      usedIn={["intents", "agents", "automations"]}
    >
      <InContext className="grid gap-2.5">
        <Decided icon="check-circle" tone="gain">Within its policies, so it sends it itself.</Decided>
        <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided>
        <Decided icon="face-id" tone="blue">It asks you first on every trade.</Decided>
        <Decided icon="stop-sign" tone="loss">Blocked by Fair price: the pool is 1.4% from Chainlink's price.</Decided>
        <Decided icon="clock" tone="warn">
          Waiting: Chainlink's price is too old to trade on. It tries again at 14:30.
        </Decided>
      </InContext>
      <UsageNote when="Under a trade, live as you type in the trade box, and on its row. Beside a Blocked pill it names only the policy and why." />
    </KitSection>
  )
}

export function IntentLineSection() {
  return (
    <KitSection
      name="Intent line"
      purpose="One trade by its id, as it stands now: the trade in words, where it is, and what its policies decided; Review where it waits for you."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["intents", "automations"]}
    >
      <InContext className="grid max-w-[520px] gap-2">
        <div className="grid gap-1 rounded-[10px] px-3 py-2.5 surface-well">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2">
              <Icon name="arrow-down-right" size={14} />
              <b className="text-label font-semibold text-ink">Buy $150 of Nvidia</b>
              <StatusPill tone="pending">Needs your approval</StatusPill>
            </span>
            <Button size="xs">
              <Icon name="face-id" size={14} />Review
            </Button>
          </div>
          <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided>
        </div>
        <div className="grid gap-1 rounded-[10px] px-3 py-2.5 surface-well">
          <span className="flex flex-wrap items-center gap-2">
            <Icon name="arrow-up-right" size={14} />
            <b className="text-label font-semibold text-ink">Sell $80 of AMD</b>
            <StatusPill tone="positive">Filled</StatusPill>
          </span>
        </div>
      </InContext>
      <UsageNote when="The trades an automation's run proposed, and a chat's trade results." />
    </KitSection>
  )
}

export function TradeApprovalCardSection() {
  return (
    <KitSection
      name="Trade approval card"
      purpose="Your own trade from chat, prepared for Face ID: the trade, exactly what it does at the quoted price, why, anything to look at twice, and the one button. Nothing happens unless you approve it."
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
                <ApprovalCard problem="Your buy didn't go through. Base didn't take it. Nothing was bought. Your cash is where it was." />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="In the assistant's chat, when it proposes a trade of your own. An agent's trade over its limit is an approval request instead."
        copy={["The button names the trade and the method: “Buy with Face ID”."]}
      />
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
