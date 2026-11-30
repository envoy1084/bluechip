import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Badge } from "@bluechip/ui/components/badge"
import { Button } from "@bluechip/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from "@bluechip/ui/components/card"
import { AreaChart, BarChart, type ChartSeries, LineChart } from "@bluechip/ui/components/chart"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { LimitList } from "../limit-list.tsx"

const DAYS = Array.from({ length: 30 }, (_, day) => day)
const DAY_LABELS = DAYS.map((day) =>
  new Date(Date.UTC(2026, 9, 31 + day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
)
// Fixed walks, so the charts read like a month of real numbers and look the same on every load.
const DRIFT = DAYS.map((day) => Math.round((2.4 + Math.sin(day * 0.45) * 1.6 + day * 0.05) * 10) / 10)
const DRIFT_SERIES: ReadonlyArray<ChartSeries> = [
  { key: "drift", label: "Drift", values: DRIFT },
  { key: "trigger", label: "Rebalances at", values: DAYS.map(() => 5), color: "var(--color-g-300)" }
]
const PROFIT_SERIES: ReadonlyArray<ChartSeries> = [{
  key: "profit",
  label: "Profit",
  values: DAYS.map((day) => Math.round(Math.sin(day * 0.32) * 140 + day * 9 - 60)),
  signed: true
}]
const WEEKS = ["6 Oct", "13 Oct", "20 Oct", "27 Oct", "3 Nov", "10 Nov", "17 Nov", "24 Nov"]
const FLOW_SERIES: ReadonlyArray<ChartSeries> = [
  { key: "bought", label: "Bought", values: [420, 380, 610, 290, 540, 470, 720, 380] },
  { key: "sold", label: "Sold", values: [120, 260, 180, 340, 90, 210, 160, 240] }
]

export function ChartSection() {
  return (
    <KitSection
      name="Chart"
      purpose="Line, area and bar charts in the series colours. Hover, or focus one and use the arrow keys, to read each value. The portfolio's own chart is PortfolioChart."
      source="@bluechip/ui/components/chart"
      usedIn={["agents"]}
    >
      <InContext>
        <div className="grid gap-3 rounded-lg bg-white p-5 shadow-e2">
          <span className="text-label-sm font-medium text-g-500">Drift from its target mix</span>
          <div className="flex items-baseline gap-2">
            <b className="text-[26px] leading-none font-semibold tracking-[-0.03em] tabular-nums">3.8%</b>
            <span className="text-label-sm font-medium text-gain">within its band</span>
          </div>
          <LineChart
            title="Drift from its target mix, last 30 days"
            labels={DAY_LABELS}
            series={DRIFT_SERIES}
            height={180}
            formatValue={(value) => `${value.toFixed(1)}%`}
            formatTick={(value) => `${value}%`}
          />
        </div>
      </InContext>
      <StateSwitch
        label="Kind"
        states={[
          {
            label: "Area, signed",
            render: () => (
              <InContext>
                <div className="rounded-lg bg-white p-5 shadow-e2">
                  <AreaChart
                    title="Profit and loss, last 30 days"
                    labels={DAY_LABELS}
                    series={PROFIT_SERIES}
                    height={200}
                    showLegend={false}
                    formatValue={(value) => formatMoney(value, { signed: true })}
                  />
                </div>
              </InContext>
            )
          },
          {
            label: "Bars",
            render: () => (
              <InContext>
                <div className="rounded-lg bg-white p-5 shadow-e2">
                  <BarChart
                    title="Bought and sold by your agents, per week"
                    labels={WEEKS}
                    series={FLOW_SERIES}
                    height={200}
                    formatValue={(value) => formatMoney(value)}
                    formatTick={(value) => `$${value}`}
                  />
                </div>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="A number over time or across a few groups. One series hides the legend; a signed series draws red under a dashed zero."
        props={[
          ["title", "What it shows, for screen readers and the keyboard. Required."],
          ["labels, series", "One label per point; each series has a key, a label, values and an optional colour."],
          ["formatValue, formatTick", "Money with cents in the tooltip, short ticks on the axis."],
          ["height, showLegend", "180 in a panel, 200 or more on its own."]
        ]}
        copy={["The title says what and over when: “Drift from its target mix, last 30 days”."]}
      />
    </KitSection>
  )
}

export function CardSection() {
  return (
    <KitSection
      name="Card"
      purpose="Groups one thing's content and actions on a soft edge. Most of the web app's panels are their own components; the dev screens use Card as is."
      source="@bluechip/ui/components/card"
      usedIn={["dev"]}
    >
      <InContext className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-start gap-2.5">
              <AgentAvatar agentId="tech-picker" />
              <div>
                <CardTitle>Tech picker</CardTitle>
                <CardDescription>Buys from Nvidia, Apple and Microsoft.</CardDescription>
              </div>
            </div>
            <CardAction>
              <Button variant="ghost" size="icon-sm" aria-label="More for Tech picker">
                <Icon name="more" size={16} />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <LimitList to={3} />
          </CardContent>
          <CardFooter>
            <StatusPill tone="positive" dot>Active</StatusPill>
            <Button variant="secondary" size="sm">Open</Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Live events</CardTitle>
            <CardDescription>GET /api/events</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <span className="grid gap-1">
              <span className="text-caption text-g-500">Heartbeats</span>
              <b className="tabular-nums">42</b>
            </span>
            <Badge variant="success">Connected</Badge>
          </CardContent>
        </Card>
      </InContext>
      <StateSwitch
        label="Variant"
        states={(["default", "flat", "raised", "interactive", "well"] as const).map((variant) => ({
          label: variant,
          render: () => (
            <InContext>
              <Card variant={variant} className="max-w-[360px]">
                <CardTitle>Cash</CardTitle>
                <CardDescription>$1,240.50 ready to trade.</CardDescription>
              </Card>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="A box for one thing when no product component fits. A card that's a link is variant interactive with render as the link."
        props={[
          ["variant", "default (e2), flat (e1), raised (e3), interactive (lifts on hover), well (recessed)."],
          [
            "CardHeader, CardAction, CardContent, CardFooter",
            "Title and line with an action on the right, the body, then the footer."
          ]
        ]}
      />
    </KitSection>
  )
}
