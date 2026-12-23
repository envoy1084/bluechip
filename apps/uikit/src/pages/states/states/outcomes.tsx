import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink, OutcomeMark, type OutcomeTone } from "@bluechip/ui/bluechip/outcome"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { ButterflyAssemble } from "@bluechip/ui/motion/butterfly-assemble"
import { type ReactNode, useEffect, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const TX = "https://basescan.org/tx/0x5f1c2a7e4b9d03f6a1e8c2b7d4f9a0e3c6b1d8f2a5e7c9b3d0f4a6e8c1b2d3e4"

function Card({ children }: { readonly children: ReactNode }) {
  return (
    <InContext frame="phone">
      <div className="rounded-lg bg-white px-5 py-6 shadow-e2">{children}</div>
    </InContext>
  )
}

// Press Buy: the wait, then the fill, as the trade screen shows it.
function LiveOutcome() {
  const [stage, setStage] = useState<"ready" | "pending" | "filled">("ready")
  useEffect(() => {
    if (stage !== "pending") return
    const timer = setTimeout(() => setStage("filled"), 1600)
    return () => clearTimeout(timer)
  }, [stage])

  return (
    <Card>
      {stage === "ready" ?
        (
          <div className="grid gap-3">
            <b className="text-title-3 font-semibold">Buy $50.00 of Apple</b>
            <Button size="lg" onClick={() => setStage("pending")}>
              <Icon name="face-id" size={18} />Buy with Face ID
            </Button>
          </div>
        ) :
        (
          <Outcome
            tone={stage === "pending" ? "pending" : "success"}
            title={stage === "pending" ? "Buying $50.00 of Apple" : "Bought $50.00 of Apple"}
            {...(stage === "pending" ? { description: "Confirming on Base, usually a few seconds." } : {})}
            actions={stage === "filled" ?
              <Button variant="secondary" className="w-full" onClick={() => setStage("ready")}>Buy more Apple</Button> :
              undefined}
          />
        )}
    </Card>
  )
}

export function OutcomeSection() {
  return (
    <KitSection
      name="Outcome"
      purpose="The wait, then how it ended."
      source="@bluechip/ui/bluechip/outcome"
      usedIn={["stocks", "intents", "agents", "funding", "recover", "assistant", "shared SignedChangeDialog"]}
    >
      <StateSwitch
        states={[
          { label: "Try it", render: () => <LiveOutcome /> },
          {
            label: "Buying",
            render: () => (
              <Card>
                <Outcome
                  tone="pending"
                  title="Buying $50.00 of Apple"
                  description="Confirming on Base, usually a few seconds."
                />
              </Card>
            )
          },
          {
            label: "Filled",
            render: () => (
              <Card>
                <Outcome
                  tone="success"
                  title="Bought $50.00 of Apple"
                  actions={<Button variant="secondary" className="w-full">Buy more Apple</Button>}
                >
                  <OrderPreview>
                    <OrderPreviewRow label="Shares bought">0.2073 shares</OrderPreviewRow>
                    <OrderPreviewRow label="Price">$241.18 a share</OrderPreviewRow>
                    <OrderPreviewRow label="You paid">$50.00</OrderPreviewRow>
                  </OrderPreview>
                  <OutcomeLink href={TX}>View on BaseScan</OutcomeLink>
                </Outcome>
              </Card>
            )
          },
          {
            label: "Failed",
            render: () => (
              <Card>
                <Outcome
                  tone="failure"
                  title="Your buy didn't go through"
                  description="Base turned it down. You can try again in a moment."
                  actions={<Button className="w-full">Try again</Button>}
                />
              </Card>
            )
          },
          {
            label: "Agent live",
            render: () => (
              <InContext>
                <div className="mx-auto grid w-full max-w-[480px] rounded-lg bg-white px-6 pt-6 pb-7 shadow-e2">
                  <Outcome
                    tone="success"
                    size="page"
                    media={
                      <ButterflyAssemble
                        seed="tech-picker"
                        label="Tech picker's butterfly"
                        className="h-[132px] w-[180px]"
                      />
                    }
                    title="Tech picker is live"
                    description="Locked with Face ID until 24 Feb. Pause it any time."
                    actions={
                      <>
                        <Button variant="secondary" className="min-w-[150px] flex-1">See all agents</Button>
                        <Button className="min-w-[150px] flex-1">
                          Go to Tech picker<Icon name="arrow-right" size={16} />
                        </Button>
                      </>
                    }
                  >
                    <ul aria-label="It can" className="grid gap-1.5 rounded-[12px] px-3.5 py-3 surface-well">
                      {["Buy Nvidia, Apple and Microsoft", "Spend up to $250 a day", "Trade up to $100 at a time"].map((
                        line
                      ) => (
                        <li key={line} className="grid grid-cols-[18px_minmax(0,1fr)] gap-1.5 text-[13.5px] text-g-800">
                          <Icon name="check" size={14} className="mt-[3px] text-gain" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </Outcome>
                </div>
              </InContext>
            )
          }
        ]}
      />
      <InContext className="flex flex-wrap justify-center gap-8">
        {(["pending", "success", "failure", "neutral"] satisfies ReadonlyArray<OutcomeTone>).map((tone) => (
          <span key={tone} className="grid justify-items-center gap-2">
            <OutcomeMark tone={tone} size={56} />
            <code className="font-mono text-[11.5px] text-g-500">{tone}</code>
          </span>
        ))}
      </InContext>
      <UsageNote
        when="Once sent, in the place it was sent from."
        props={[
          ["tone", "pending, success or failure; neutral for an end that's neither."],
          ["size", "card (a 40 px mark) or page (56 px, with media like the agent's butterfly)."],
          ["actions, children", "The next step; the receipt and a BaseScan link under the words."]
        ]}
        copy={[
          "Title: what it does, then what it did: “Buying $50.00 of Apple”, “Bought $50.00 of Apple”.",
          "A fill needs no line under its title: the receipt says what it got.",
          "A failure says Base turned it down, then offers Try again."
        ]}
      />
    </KitSection>
  )
}

type AgentTrade =
  | { readonly label: string; readonly status: keyof typeof STATUS; readonly note: ReactNode; readonly cancel?: true }
  | { readonly label: string; readonly status: keyof typeof STATUS; readonly quiet: string }

// `INTENT_STATUS`'s words and tones for the statuses shown here.
const STATUS = {
  deciding: { label: "Checking", tone: "pending" },
  waiting: { label: "Waiting", tone: "attention" },
  needsApproval: { label: "Needs your approval", tone: "pending" },
  blocked: { label: "Blocked", tone: "negative" },
  declined: { label: "Declined", tone: "neutral" },
  expired: { label: "Timed out", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" }
} as const satisfies Record<string, { readonly label: string; readonly tone: StatusTone }>

function Line({ icon, tone, children }: { readonly icon: IconName; readonly tone: string; readonly children: string }) {
  return (
    <span className={cn("flex items-start gap-1.5 text-label-sm font-[550]", tone)}>
      <Icon name={icon} size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </span>
  )
}

const AGENT_TRADES: ReadonlyArray<AgentTrade> = [
  {
    label: "Checking",
    status: "deciding",
    note: (
      <p className="flex items-center gap-2 text-label-sm text-g-600">
        <Spinner size={14} />Checking it against the agent's rules…
      </p>
    ),
    cancel: true
  },
  {
    label: "Blocked by a rule",
    status: "blocked",
    note: (
      <Line icon="stop-sign" tone="text-loss">
        Blocked by Max in one stock. It would put over 30% of your money in Nvidia.
      </Line>
    )
  },
  {
    label: "Waiting",
    status: "waiting",
    note: <WaitingNote reason="prices" retryAt="14:30" detail="Markets are closed, and it waits for them to open." />,
    cancel: true
  },
  {
    label: "Over a plan limit",
    status: "blocked",
    note: (
      <LimitNotice
        title="No more agent trades today"
        resetsAt="01:00"
        action={<Button variant="secondary" size="sm">See your plan</Button>}
      >
        Your plan's limit of 500 agent trades a day is reached.
      </LimitNotice>
    )
  },
  {
    label: "Switched off",
    status: "blocked",
    note: (
      <Line icon="pause" tone="text-warn">
        Not sent: bluechip has paused trading for now. Base is upgrading its network.
      </Line>
    )
  },
  {
    label: "Needs you",
    status: "needsApproval",
    note: (
      <div className="grid gap-3">
        <Line icon="face-id" tone="text-blue">Over its $100 limit, so it needs your approval.</Line>
        <div className="grid gap-2">
          <Button size="lg">
            <Icon name="face-id" size={18} />Approve with Face ID
          </Button>
          <Button variant="ghost">Decline</Button>
        </div>
      </div>
    )
  },
  { label: "Declined", status: "declined", quiet: "You declined it." },
  { label: "Timed out", status: "expired", quiet: "It ran out before it was sent." },
  { label: "Cancelled", status: "cancelled", quiet: "You cancelled it." }
]

export function AgentTradeSection() {
  return (
    <KitSection
      name="Agent trade"
      purpose="A trade you asked an agent for, before it's sent: checking, blocked, waiting, asking you, or ended unsent."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["intents", "assistant", "approvals"]}
    >
      <StateSwitch
        states={AGENT_TRADES.map((trade) => ({
          label: trade.label,
          render: () => (
            <InContext frame="phone">
              <div className="grid gap-3 rounded-lg bg-white p-4 shadow-e2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-[15px] font-semibold tracking-[-0.01em]">Buy $150.00 of Nvidia</b>
                  <StatusPill tone={STATUS[trade.status].tone}>{STATUS[trade.status].label}</StatusPill>
                </div>
                {"quiet" in trade ?
                  (
                    <p className="inline-flex items-center gap-1.5 text-label-sm text-g-600">
                      <Icon name="shield" size={14} />
                      {trade.quiet}
                    </p>
                  ) :
                  trade.note}
                {"cancel" in trade ?
                  (
                    <div className="flex justify-end">
                      <Button variant="secondary" size="sm">Cancel trade</Button>
                    </div>
                  ) :
                  null}
              </div>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Before it's sent; then it's an Outcome."
        props={[
          ["StatusPill", "The trade's status in the words and tone of INTENT_STATUS."],
          [
            "The decision",
            "A wait as a WaitingNote, a plan's limit as a LimitNotice, anything else as its decision line."
          ]
        ]}
        copy={[
          "A block names the rule by its title and says why: Blocked by Max in one stock. …",
          "A trade that ended unsent says only how: You declined it."
        ]}
      />
    </KitSection>
  )
}
