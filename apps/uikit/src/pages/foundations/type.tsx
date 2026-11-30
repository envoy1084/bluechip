import { Price, PriceChange } from "@bluechip/ui/bluechip/price-change"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import {
  formatChange,
  formatDate,
  formatMarketTime,
  formatMoney,
  formatPercent,
  formatRelative,
  formatShareCount,
  formatTime
} from "@bluechip/ui/lib/format"
import type { ReactNode } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"

const SCALE = [
  ["display-1", "64 / 1, −4.5%", "text-display-1 font-semibold", "$12,480.36"],
  ["display-2", "48 / 1.04, −4%", "text-display-2 font-semibold", "Agents that keep to your limits."],
  ["display-3", "40 / 1.06, −4%", "text-display-3 font-semibold", "Your portfolio"],
  ["title-1", "28 / 1.15, −3%", "text-title-1 font-semibold", "Tech picker"],
  ["title-2", "22 / 1.2, −2.5%", "text-title-2 font-semibold", "Approve this trade?"],
  ["title-3", "18 / 1.3, −2%", "text-title-3 font-semibold", "Bought $150.00 of Nvidia"],
  ["body-lg", "16 / 1.55", "text-body-lg", "Base checks every trade against its limits before it happens."],
  ["body", "15 / 1.55", "text-body", "It can never send money out of your account."],
  ["body-sm", "14 / 1.5", "text-body-sm", "0.8268 shares at $181.42"],
  ["label", "13 / 1.4", "text-label font-[550]", "Trade size"],
  ["label-sm", "12.5 / 1.4", "text-label-sm text-g-500", "Only you see this."],
  ["caption", "12 / 1.4", "text-caption text-g-500", "2 min ago"],
  ["caption-sm", "11 / 1.35", "text-caption-sm text-g-500", "Prices from Chainlink"]
] as const

// A fixed moment, so the examples read the same on every load: Monday 1 December 2026, 14:30 UTC.
const AT = Date.UTC(2026, 11, 1, 14, 30)

const FORMATS: ReadonlyArray<readonly [name: string, example: string, rule: string]> = [
  ["formatMoney", formatMoney(12480.36), "Dollars, commas, always two decimals."],
  [
    "formatMoney compact",
    formatMoney(1_240_500, { compact: true }),
    "Only in charts, tiles and tickers, from $10,000."
  ],
  ["formatChange", `${formatChange(224.1)}, ${formatChange(-3)}`, "Always signed, with a true minus."],
  [
    "formatPercent",
    `${formatPercent(1.82)}, ${formatPercent(-0.6, { arrow: true })}`,
    "Two decimals, signed or with an arrow."
  ],
  [
    "formatShareCount",
    `${formatShareCount(1)}, ${formatShareCount(0.8268)}`,
    "Shares with their noun, up to 8 decimals."
  ],
  ["formatDate", formatDate(AT, { timeZone: "Europe/London" }), "Weekday, day, month, 24-hour time. No numeric dates."],
  ["formatTime", formatTime(AT, { timeZone: "Europe/London" }), "24-hour."],
  ["formatMarketTime", formatMarketTime(AT), "Market hours in New York time first."],
  ["formatRelative", formatRelative(AT - 120_000, AT), "For the last day, then the date."]
]

function Token({ children }: { readonly children: ReactNode }) {
  return (
    <code className="w-fit rounded-[5px] bg-white px-1.5 py-px font-mono text-[11.5px] text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
      {children}
    </code>
  )
}

export function TypePage() {
  return (
    <KitPage
      title="Type"
      intro="Inter for everything, Doto only on ticker chips. Tight titles, short lines, and numbers in tabular figures written by one set of formatters."
    >
      <KitSection
        name="Type scale"
        purpose="Thirteen steps from the landing's display to the smallest caption. Each class sets size, line height and tracking together."
        source="packages/ui/src/styles/theme.css"
        usedIn={["every feature"]}
      >
        <InContext frame="phone" className="grid gap-1.5">
          <span className="text-label-sm font-medium text-g-500">Tech picker</span>
          <b className="text-title-1 font-semibold">Approve this trade?</b>
          <p className="text-body-sm text-g-600">
            It wants to buy $150.00 of Nvidia. That's over its $100 limit, so it needs your approval.
          </p>
          <span className="text-caption text-g-500">2 min ago</span>
        </InContext>
        <div className="grid divide-y divide-g-100 rounded-lg bg-white px-5 shadow-e1">
          {SCALE.map(([token, spec, className, sample]) => (
            <div key={token} className="grid items-baseline gap-1 py-4 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-6">
              <span className="grid gap-0.5">
                <Token>text-{token}</Token>
                <span className="text-caption text-g-400 tabular-nums">{spec}</span>
              </span>
              <p className={`min-w-0 truncate text-ink ${className}`}>{sample}</p>
            </div>
          ))}
          <div className="grid items-baseline gap-1 py-4 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-6">
            <Token>font-pixel</Token>
            <span className="flex flex-wrap gap-2">
              <TickerChip symbol="NVDA" size="lg" />
              <TickerChip symbol="AAPL" size="lg" />
              <TickerChip symbol="TSLA" size="lg" />
            </span>
          </div>
        </div>
        <UsageNote
          when="Display sizes only on the landing and big moments; screens start at title-1. Body copy stays under about 68 characters a line."
          copy={[
            "Sentence case everywhere, titles included.",
            "Doto is for ticker symbols on their chip, nothing else."
          ]}
        />
      </KitSection>

      <KitSection
        name="Numbers"
        purpose="Money, changes, shares and times, written by @bluechip/ui/lib/format so the same value reads the same everywhere, in tabular figures so columns line up."
        source="@bluechip/ui/lib/format"
        usedIn={["every feature"]}
      >
        <InContext frame="phone" className="grid gap-3">
          <span className="flex items-center gap-2">
            <TickerChip symbol="NVDA" />
            <span className="text-body-sm font-semibold">Nvidia</span>
          </span>
          <Price price={181.42} change={1.86} changeAmount={3.31} size="xl" flash={false} />
          <span className="text-label text-g-500">
            Your 12.4 shares are worth{" "}
            <b className="font-semibold text-ink tabular-nums">{formatMoney(2249.61)}</b>, today{" "}
            <PriceChange value={1.86} size="sm" />
          </span>
        </InContext>
        <dl className="grid divide-y divide-g-100 rounded-lg bg-white px-5 shadow-e1">
          {FORMATS.map(([name, example, rule]) => (
            <div
              key={name}
              className="grid gap-1 py-3 sm:grid-cols-[190px_220px_minmax(0,1fr)] sm:items-center sm:gap-6"
            >
              <dt>
                <Token>{name}</Token>
              </dt>
              <dd className="text-body-sm font-semibold tabular-nums">{example}</dd>
              <dd className="text-label text-g-500">{rule}</dd>
            </div>
          ))}
        </dl>
        <UsageNote
          when="Every number a person reads. Never toFixed or toLocaleString in a screen; a price with its change is Price or PriceChange."
          props={[
            ["Price", "A price that rolls and flashes when it moves, with its change."],
            ["PriceChange", "A change in percent (and dollars), coloured and signed."]
          ]}
          copy={[
            "Times are the viewer's own zone, named when it matters (“09:30 New York”).",
            "Negative is a true minus (−$3.00), never a hyphen or brackets."
          ]}
        />
      </KitSection>
    </KitPage>
  )
}
