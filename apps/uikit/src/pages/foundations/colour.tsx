import { AllocationDonut } from "@bluechip/ui/bluechip/allocation-donut"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { CASH_SYMBOL, TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { cn } from "@bluechip/ui/lib/cn"
import { TICKERS } from "@bluechip/ui/lib/tickers"
import type { ReactNode } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { BRAND, MEANINGS, NEUTRALS, SERIES, type Swatch } from "./colour/tokens.ts"

function Token({ children }: { readonly children: ReactNode }) {
  return (
    <code className="w-fit rounded-[5px] bg-white px-1.5 py-px font-mono text-[11.5px] text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
      {children}
    </code>
  )
}

function Swatches({ swatches }: { readonly swatches: ReadonlyArray<Swatch> }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
      {swatches.map((swatch) => (
        <li key={swatch.token} className="grid content-start gap-2 rounded-lg bg-white p-2 pb-3 shadow-e1">
          <span className={cn("h-14 rounded-md shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]", swatch.className)} />
          <span className="grid gap-0.5 px-1">
            <span className="text-label font-semibold">{swatch.token}</span>
            <span className="font-mono text-caption-sm text-g-500 uppercase">{swatch.hex}</span>
            {swatch.use === undefined ? null : <span className="text-caption text-g-500">{swatch.use}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function ColourPage() {
  return (
    <KitPage
      title="Colour"
      intro="Base Blue leads and neutrals carry the interface; four colours carry meaning and every stock keeps its company's own. Use the names as Tailwind classes (bg-blue, text-loss); there is no other palette, and no dark theme."
    >
      <KitSection
        name="Brand"
        purpose="Base Blue for the one action that matters, links and the logo; the brights only in art, charts and illustrations."
        source="packages/ui/src/styles/theme.css"
        usedIn={["every feature"]}
      >
        <InContext className="flex flex-wrap items-center gap-3">
          <Button>Buy with Face ID</Button>
          <a href="#brand" className="text-body-sm font-[550] text-blue">See all activity</a>
          <span className="rounded-md bg-blue-50 px-3 py-2 text-label text-blue shadow-[inset_0_0_0_1px_var(--color-info-line)]">
            Picked
          </span>
        </InContext>
        <Swatches swatches={BRAND} />
        <UsageNote
          when="Blue says “you can press this” or “this is bluechip”. Don't use it for a state: that's info, which happens to share its hex."
          copy={["Never pair blue and loss red as equals; red is only for what went wrong or can't be undone."]}
        />
      </KitSection>

      <KitSection
        name="Neutrals"
        purpose="The canvas, cards and the greys of text, from the page up to ink. Depth comes from shadows, not borders."
        source="packages/ui/src/styles/theme.css"
        usedIn={["every feature"]}
      >
        <InContext className="grid gap-1">
          <span className="text-label-sm font-medium text-g-500">Sunday, 30 November</span>
          <b className="text-title-2 font-semibold text-ink">Good morning, Alex</b>
          <p className="text-body-sm text-g-600">The US market opens at 14:30 your time.</p>
        </InContext>
        <Swatches swatches={NEUTRALS} />
        <UsageNote when="ink for titles and numbers, g-600 for body, g-500 for the line under a title, g-400 only for placeholders and quiet icons. Pages sit on canvas, cards on white." />
      </KitSection>

      <KitSection
        name="Meaning"
        purpose="Gain, loss, warn and info, each as text, a wash and a line. Every pair passes AA on white and on its own wash."
        source="packages/ui/src/styles/theme.css"
        usedIn={["lib/intentStatus", "lib/agentState", "lib/automationWords", "every StatusPill"]}
      >
        <InContext className="flex flex-wrap items-center gap-2">
          <StatusPill tone="positive">Filled</StatusPill>
          <StatusPill tone="negative">Blocked</StatusPill>
          <StatusPill tone="attention">Waiting</StatusPill>
          <StatusPill tone="pending">Needs your approval</StatusPill>
          <StatusPill tone="neutral">Declined</StatusPill>
        </InContext>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-3">
          {MEANINGS.map((meaning) => (
            <li key={meaning.name} className="grid gap-3 rounded-lg bg-white p-3 shadow-e1">
              <span className="flex h-14 overflow-hidden rounded-md shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]">
                {meaning.swatches.map((swatch) => (
                  <span
                    key={swatch.token}
                    className={cn("flex-1", swatch.className)}
                  />
                ))}
              </span>
              <span className="grid gap-1">
                <span className={cn("text-label font-semibold", meaning.text)}>{meaning.name}</span>
                <span className="text-caption text-g-500">{meaning.use}</span>
                <span className="flex flex-wrap gap-1">
                  {meaning.swatches.map((swatch) => <Token key={swatch.token}>{swatch.token}</Token>)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <UsageNote
          when="Only for what something is or how it went. A price going up is gain, a trade that filled is gain, a limit that held is loss with a shield icon, never a celebration."
          copy={[
            "Colour never carries meaning alone: a pill has its word, a change has its sign (+ or a true minus).",
            "Screens take a status's tone and words from one map per concept in lib/, never their own."
          ]}
        />
      </KitSection>

      <KitSection
        name="Chart series"
        purpose="The order charts and mix editors colour their parts in. Cash is always grey and always last."
        source="packages/ui/src/styles/theme.css"
        usedIn={["portfolio", "agents"]}
      >
        <InContext className="flex h-4 overflow-hidden rounded-full p-0">
          {SERIES.map((swatch) => <span key={swatch.token} className={cn("flex-1", swatch.className)} />)}
        </InContext>
        <Swatches swatches={SERIES} />
        <UsageNote when="Series without a stock of their own: a chart's lines, a target mix's parts. A stock's slice uses its ticker colour." />
      </KitSection>

      <KitSection
        name="Tickers"
        purpose="Every stock in its company's own colours, the same everywhere so people learn them: the chip's gradient, its text, and the solid used in charts. Each pair keeps the text at AA."
        source="@bluechip/ui/lib/tickers"
        usedIn={["activity", "agents", "assistant", "automations", "intents", "landing", "portfolio", "stocks"]}
      >
        <InContext className="grid items-center gap-6 sm:grid-cols-[180px_minmax(0,1fr)]">
          <AllocationDonut
            slices={[
              { id: "NVDA", label: "Nvidia", current: 32 },
              { id: "AAPL", label: "Apple", current: 24 },
              { id: "MSFT", label: "Microsoft", current: 18 },
              { id: "TSLA", label: "Tesla", current: 11 },
              { id: "cash", label: "Cash", current: 15 }
            ]}
          />
          <span className="flex flex-wrap gap-2">
            {TICKERS.map((ticker) => <TickerChip key={ticker.symbol} symbol={ticker.symbol} size="lg" />)}
            <TickerChip symbol={CASH_SYMBOL} size="lg" />
            <TickerChip symbol="XYZ" size="lg" unavailable />
          </span>
        </InContext>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {TICKERS.map((ticker) => (
            <li key={ticker.symbol} className="flex items-center gap-3 rounded-lg bg-white p-3 shadow-e1">
              <TickerChip symbol={ticker.symbol} />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-label font-semibold">{ticker.name}</span>
                <span className="font-mono text-caption-sm text-g-500 uppercase">
                  {ticker.colors.top} {ticker.colors.bottom}
                </span>
              </span>
              <span
                aria-hidden
                className="size-6 rounded-full shadow-[inset_0_0_0_1px_rgba(10,11,13,.08)]"
                style={{ background: ticker.colors.bottom }}
              />
            </li>
          ))}
        </ul>
        <UsageNote
          when="Every mention of a stock: a TickerChip, never a hand-made pill. Charts and allocation slices take tickerColors(symbol).bottom."
          props={[
            [
              "TICKERS, findTicker, tickerColors",
              "The stocks bluechip trades with their colours; any other symbol is Base Blue."
            ],
            ["TickerChip unavailable", "A stock bluechip doesn't trade, struck through and grey."]
          ]}
          copy={["Cash is USDC, the one neutral chip, with its coin."]}
        />
      </KitSection>
    </KitPage>
  )
}
