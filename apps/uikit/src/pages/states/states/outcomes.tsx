import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome, OutcomeLink, OutcomeMark, type OutcomeTone } from "@bluechip/ui/bluechip/outcome"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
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
            description={stage === "pending" ? "Base confirms it in a couple of seconds." : "It's in your portfolio."}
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
                  description="Base confirms it in a couple of seconds."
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
                  description="It's in your portfolio."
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
                  description="Base didn't take it. Nothing was bought. Your cash is where it was."
                  actions={<Button className="w-full">Try again</Button>}
                />
              </Card>
            )
          },
          {
            label: "Declined",
            render: () => (
              <Card>
                <Outcome
                  tone="neutral"
                  title="Declined"
                  description="You declined it. Nothing was bought. Your cash is where it was."
                  actions={<Button variant="secondary" className="w-full">Done</Button>}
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
                        agentId="tech-picker"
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
          ["tone", "pending, success, failure, neutral."],
          ["size", "card (a 40 px mark) or page (56 px, with media like the agent's butterfly)."],
          ["actions, children", "The next step; the receipt and a BaseScan link under the words."]
        ]}
        copy={[
          "Title: what it does, then what it did: “Buying $50.00 of Apple”, “Bought $50.00 of Apple”.",
          "A failure says Base didn't take it and that nothing moved, then offers Try again."
        ]}
      />
    </KitSection>
  )
}

interface AgentTrade {
  readonly label: string
  readonly status: string
  readonly tone: StatusTone
  readonly icon: IconName
  readonly line: string
  readonly lineTone: string
  readonly after?: string
}

const AGENT_TRADES: ReadonlyArray<AgentTrade> = [
  {
    label: "Blocked by a limit",
    status: "Blocked",
    tone: "negative",
    icon: "stop-sign",
    line: "Blocked by Max in one stock: Nvidia would be 31% of your portfolio, over its 25%.",
    lineTone: "text-loss",
    after: "Nothing was bought. Your cash is where it was."
  },
  {
    label: "Waiting",
    status: "Waiting",
    tone: "attention",
    icon: "clock",
    line: "Waiting: prices are paused and this agent doesn't trade on them. It tries again at 14:30.",
    lineTone: "text-warn"
  },
  {
    label: "Needs you",
    status: "Needs your approval",
    tone: "pending",
    icon: "face-id",
    line: "Over its $100 limit, so it needs your approval.",
    lineTone: "text-blue"
  },
  {
    label: "Timed out",
    status: "Timed out",
    tone: "neutral",
    icon: "hourglass",
    line: "It ran out before it was sent.",
    lineTone: "text-g-600",
    after: "Nothing was bought. Your cash is where it was."
  }
]

export function AgentTradeSection() {
  return (
    <KitSection
      name="Agent trade"
      purpose="Blocked, waiting or asking you."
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
                  <StatusPill tone={trade.tone}>{trade.status}</StatusPill>
                </div>
                <span className={cn("flex items-start gap-1.5 text-label-sm font-[550]", trade.lineTone)}>
                  <Icon name={trade.icon} size={14} className="mt-px shrink-0" />
                  <span>{trade.line}</span>
                </span>
                {trade.after === undefined ?
                  null :
                  (
                    <p className="inline-flex items-center gap-1.5 text-label-sm text-g-600">
                      <Icon name="shield" size={14} />
                      {trade.after}
                    </p>
                  )}
                {trade.status === "Needs your approval" ?
                  (
                    <div className="grid gap-2">
                      <Button size="lg">
                        <Icon name="face-id" size={18} />Approve with Face ID
                      </Button>
                      <Button variant="ghost">Decline</Button>
                    </div>
                  ) :
                  trade.status === "Waiting" ?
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
            "The decision line",
            "The limit's decision with its icon: check-circle passes, face-id asks, stop-sign blocks, clock waits."
          ]
        ]}
        copy={[
          "A block names the limit by its title and says why: “Blocked by Max in one stock: …”.",
          "A wait says why and when it tries again."
        ]}
      />
    </KitSection>
  )
}
