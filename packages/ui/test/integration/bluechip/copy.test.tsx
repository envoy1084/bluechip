import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { AgentCard } from "@bluechip/ui/bluechip/agent-card"
import { AllocationBar, AllocationCompare } from "@bluechip/ui/bluechip/allocation-bar"
import { ExportRow } from "@bluechip/ui/bluechip/export-row"
import { GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
import { LaneQueue } from "@bluechip/ui/bluechip/lane-queue"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { SecurityLogRow } from "@bluechip/ui/bluechip/security-log-row"
import { SwitchBanner } from "@bluechip/ui/bluechip/switch-banner"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

const ignore = () => {}

describe("copy", () => {
  it("no merged or v1 component says anything with a middle dot", async () => {
    const screen = await render(
      <>
        <UsageMeter label="Spent today" used={140} limit={200} resetsAt="midnight UTC" />
        <UsageMeter label="Spent today" used={200} limit={200} resetsAt="midnight UTC" />
        <UsageMeter label="Trades today" used={2} limit={null} />
        <UsageMeter variant="ring" label="Trades today" used={3} limit={5} detail="of 5" />
        <UsageMeter variant="dial" label="Daily budget" used={140} limit={200} dayGone={0.5} />
        <AllocationBar weight={30} cap={25} label="Nvidia" />
        <AllocationCompare changes={[{ id: "NVDA", label: "Nvidia", before: 40, after: 30 }]} />
        <AgentCard layout="glance" stocks={[]} stats={[{ label: "A day", value: "$250" }]} direction="Buys only" />
        {(["pending", "applied", "dismissed"] as const).map((status) => (
          <AgentCard
            key={status}
            layout="control"
            action="pause"
            agentName="Tech picker"
            status={status}
            busy={null}
            onConfirm={ignore}
            onDismiss={ignore}
          />
        ))}
        <RouteBreakdown
          venues={[{ name: "Kyber", share: 100, path: ["USDC", "WETH", "NVDA"] }]}
          arrived="0.2391 NVDA"
          minimum="0.2379 NVDA"
          gas="$0.02"
          gasPaidBy="usdc"
          reason="It brought the most after gas."
        />
        <RouteBreakdown state="error" onRetry={ignore} />
        {(["cash", "shares", "chain", "limit", "approval", "sponsoredGas", "prices", "gas", "dayEnding"] as const).map((
          reason
        ) => <WaitingNote key={reason} reason={reason} retryAt="2:15 PM" />)}
        <LimitNotice resetsAt="01:00">You've used your 50 automation runs today.</LimitNotice>
        <GasModePicker
          defaultValue="sponsoredFirst"
          allowed={["sponsoredFirst"]}
          budget={{ used: 2, limit: 2 }}
          resetsAt="1 December"
        />
        <GasModePicker state="error" budget={{ used: 0, limit: 2 }} resetsAt="1 December" />
        {(["trading", "stocks", "sponsorship", "automations", "assistant", "telegram", "bundler"] as const).map((
          part
        ) => <SwitchBanner key={part} part={part} stocks={["Nvidia", "Tesla"]} reason="Back soon." />)}
        <LaneQueue
          agentName="Tech picker"
          trades={[
            { id: "1", title: "Buy $50 of Nvidia", status: "sending" },
            { id: "2", title: "Sell $20 of Tesla", status: "confirming" },
            { id: "3", title: "Buy $10 of Apple", status: "waiting" },
            { id: "4", title: "Buy $10 of Meta", status: "queued" }
          ]}
        />
        <LaneQueue agentName="Tech picker" trades={[]} />
        <LaneQueue agentName="Tech picker" trades={[]} state="error" />
        <PlanCard name="Free" includes={["3 agents"]} note="Support raised your agents to 5." />
        <PlanCard state="error" name="" includes={[]} />
        <UsageList
          items={[
            { id: "runs", label: "Automation runs", used: 12, limit: 50, period: "day", resetsAt: "01:00" },
            { id: "exports", label: "Exports", used: 5, limit: 5, period: "month", resetsAt: "1 December" }
          ]}
        />
        <UsageList items={[]} />
        <UsageList items={[]} state="error" />
        {(["allowed", "refused", "failed"] as const).map((outcome) => (
          <SecurityLogRow
            key={outcome}
            summary="Paused Tech picker"
            actor="You"
            via="on the web"
            device="Safari on Mac"
            at="Today at 9:41"
            outcome={outcome}
            reason="Asked to"
          />
        ))}
        {(["building", "ready", "failed"] as const).map((status) => (
          <ExportRow
            key={status}
            kind="realisedPnl"
            taxYear={2026}
            format="csv"
            status={status}
            requestedAt="today at 9:41"
            href="https://files.example/export.csv"
            expiresOn="7 December"
            onRetry={ignore}
          />
        ))}
        <AdminReasonField />
      </>
    )

    expect(screen.container.textContent?.includes("·")).toBe(false)
  })
})
