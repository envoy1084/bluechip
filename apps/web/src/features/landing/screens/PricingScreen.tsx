import type { BillingPeriod } from "@bluechip/domain/plans/Prices"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@bluechip/ui/components/accordion"
import { Link } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { previousPage, track } from "../../../lib/analytics.ts"
import { templatePath } from "../../../lib/pagePath.ts"
import { FinalCta } from "../components/FinalCta.tsx"
import { LandingFooter } from "../components/LandingFooter.tsx"
import { LandingNav } from "../components/LandingNav.tsx"
import { FeeCalculator } from "../components/pricing/FeeCalculator.tsx"
import { PlanComparison } from "../components/pricing/PlanComparison.tsx"
import { PeriodToggle, PricingPlans } from "../components/pricing/PricingPlans.tsx"
import { Reveal } from "../components/Reveal.tsx"
import { SectionIntro } from "../components/SectionIntro.tsx"
import { PRICING_QUESTIONS } from "../model/pricing.ts"

const SECTION = "px-4 py-16 sm:px-6 sm:py-24"
const WIDTH = "mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-10"

/**
 * The public page at `/pricing`: the three plans side by side (by the month or the year), what a month's trading would
 * cost on each, everything each includes, and short answers about paying. The way in
 * leads to the app: Free to sign up, a paid plan to your plan page.
 */
export function PricingScreen() {
  const [period, setPeriod] = useState<BillingPeriod>("month")
  useEffect(() => {
    const from = previousPage()
    track({ _tag: "pricing_viewed", from: from === undefined ? "direct" : templatePath(from) })
  }, [])

  return (
    <div data-page="pricing" className="min-h-dvh bg-white text-ink">
      <LandingNav />
      <main>
        <section
          aria-labelledby="pricing-title"
          className="bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,var(--color-blue-50),transparent_70%)] px-4 pt-32 pb-16 sm:px-6 sm:pt-40"
        >
          <div className={WIDTH}>
            <Reveal className="grid justify-items-center gap-4 text-center">
              <span className="text-label font-semibold text-blue">Pricing</span>
              <h1
                id="pricing-title"
                className="max-w-[16ch] text-[clamp(38px,5.6vw,64px)] leading-[1.02] font-semibold tracking-[-0.045em] text-balance"
              >
                Lower fees as you trade more
              </h1>
              <PeriodToggle period={period} onChange={setPeriod} />
            </Reveal>
            <Reveal delay={80}>
              <PricingPlans period={period} />
            </Reveal>
          </div>
        </section>

        <section aria-labelledby="pricing-calculator" className={`${SECTION} bg-g-50`}>
          <div className={WIDTH}>
            <SectionIntro kicker="Calculator" title={<span id="pricing-calculator">Which plan costs you least</span>}>
              Move the slider to what you and your agents trade in a month. Each plan's cost is its fees plus its price,
              {period === "year" ? " a year's price spread over twelve months." : " by the month."}
            </SectionIntro>
            <Reveal delay={80}>
              <FeeCalculator period={period} />
            </Reveal>
          </div>
        </section>

        <section aria-labelledby="pricing-compare" className={`${SECTION} bg-g-50`}>
          <div className={WIDTH}>
            <SectionIntro kicker="Compare" title={<span id="pricing-compare">Everything each plan includes</span>}>
              Your own trades and anything that keeps you safe are never limited, on any plan.
            </SectionIntro>
            <Reveal delay={80}>
              <PlanComparison />
            </Reveal>
          </div>
        </section>

        <section aria-labelledby="pricing-questions" className={SECTION}>
          <div className={`${WIDTH} items-start lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]`}>
            <SectionIntro kicker="Questions" title={<span id="pricing-questions">Paying for a plan</span>}>
              More in{" "}
              <Link
                to="/help/$slug"
                params={{ slug: "fees-and-plans" }}
                className="font-medium text-blue hover:underline"
              >
                Fees and plans
              </Link>{" "}
              and the <Link to="/legal/terms" className="font-medium text-blue hover:underline">terms</Link>.
            </SectionIntro>
            <Reveal delay={80}>
              <Accordion
                hiddenUntilFound
                defaultValue={PRICING_QUESTIONS.slice(0, 1).map(([question]) => question)}
                className="shadow-e2"
              >
                {PRICING_QUESTIONS.map(([question, answer]) => (
                  <AccordionItem key={question} value={question}>
                    <AccordionTrigger>{question}</AccordionTrigger>
                    <AccordionContent>{answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Reveal>
          </div>
        </section>

        <FinalCta
          title="Start on Free. Upgrade when it pays."
          text="Make your account with Face ID in seconds. Your plan page shows what a larger plan would have saved you."
          scene="coin"
          section="pricing"
        />
      </main>
      <LandingFooter />
    </div>
  )
}
