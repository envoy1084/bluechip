import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TradeFill } from "@bluechip/ui/bluechip/trade-receipt"
import { Icon } from "@bluechip/ui/icons/icon"
import { AerodromeLogo, KyberSwapLogo, ZeroExLogo } from "@bluechip/ui/logos/venues"
import type { ReactNode } from "react"
import { Reveal } from "./Reveal.tsx"
import { SectionIntro } from "./SectionIntro.tsx"

const VENUES: ReadonlyArray<{ readonly logo: ReactNode; readonly name: string; readonly text: string }> = [
  { logo: <AerodromeLogo />, name: "Aerodrome", text: "Its own pool, or a path through other pools" },
  { logo: <KyberSwapLogo />, name: "KyberSwap", text: "Looks across Base's exchanges at once" },
  { logo: <ZeroExLogo />, name: "0x", text: "Another aggregator, for a second quote" }
]

/**
 * Routes: every trade is quoted on each venue its rules allow and goes where it brings the most after gas, shown with
 * the app's own fill and route breakdown, as a trade's popover opens it.
 */
export function Routes() {
  return (
    <section
      id="routes"
      aria-labelledby="landing-routes"
      className="scroll-mt-20 overflow-hidden bg-white px-4 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="grid gap-8">
          <SectionIntro kicker="Routes" title={<span id="landing-routes">The best price, every trade</span>}>
            Each trade is quoted everywhere its rules allow, and goes where it brings the most after gas.
          </SectionIntro>
          <ul className="grid gap-3.5">
            {VENUES.map((venue, index) => (
              <Reveal as="li" key={venue.name} delay={index * 90} className="flex items-center gap-3.5">
                <span
                  aria-hidden
                  className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-white shadow-[inset_0_0_0_1px_var(--color-g-100)] [&_svg]:max-h-[22px] [&_svg]:max-w-[26px]"
                >
                  {venue.logo}
                </span>
                <span className="grid">
                  <b className="text-body font-semibold">{venue.name}</b>
                  <span className="text-body-sm text-g-600">{venue.text}</span>
                </span>
              </Reveal>
            ))}
          </ul>
        </div>

        <Reveal delay={120} aria-hidden className="grid gap-3 rounded-[28px] bg-g-50 p-3 sm:p-5">
          <div className="grid gap-3 rounded-lg bg-white p-4 shadow-e2">
            <span className="flex items-center justify-between gap-3">
              <b className="text-body font-semibold">Bought $100.00 of Nvidia</b>
              <StatusPill tone="positive" dot>Filled</StatusPill>
            </span>
            <TradeFill
              side="buy"
              total={100}
              shares={0.5512}
              price={181.42}
              route={
                <span className="inline-flex items-center gap-1 text-label-sm text-g-600">
                  Filled across 2 venues<Icon name="info" size={13} className="text-g-400" />
                </span>
              }
            />
          </div>
          <RouteBreakdown
            venues={[{ name: "Aerodrome pool", share: 70 }, {
              name: "KyberSwap",
              share: 30,
              path: ["USDC", "WETH", "NVDA"]
            }]}
            arrived="0.5512 NVDA"
            minimum="0.5457 NVDA"
            gas="$0.01"
            gasPaidBy="sponsored"
            reason="It brought the most after gas."
          />
          <p className="text-center text-caption text-g-500">An example trade.</p>
        </Reveal>
      </div>
    </section>
  )
}
