import { buttonVariants } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { Link } from "@tanstack/react-router"
import { feeBpsOf, feeRateText, PLAN_NAMES, PLAN_PITCHES, planTitle, priceText } from "../../../lib/planOffers.ts"
import { Reveal } from "./Reveal.tsx"
import { SectionIntro } from "./SectionIntro.tsx"

/** The plans in brief: each one's fee per trade and price, and the way to the pricing page for the rest. */
export function Pricing() {
  return (
    <section
      id="pricing"
      aria-labelledby="landing-pricing"
      className="scroll-mt-20 bg-g-50 px-4 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto grid max-w-[1200px] gap-12">
        <SectionIntro kicker="Pricing" title={<span id="landing-pricing">A small fee on each trade</span>}>
          Start on Free. Paid plans lower the fee and raise your limits, prepaid in USDC and never renewed without you.
        </SectionIntro>
        <Reveal delay={80} className="grid gap-4 md:grid-cols-3">
          {PLAN_NAMES.map((plan) => (
            <div
              key={plan}
              className={cn(
                "grid content-start gap-3 rounded-xl bg-white p-6 shadow-e2",
                plan === "plus" && "shadow-[0_0_0_1.5px_var(--color-blue),0_16px_32px_-16px_rgba(42,91,255,.28)]"
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-title-3 font-semibold">{planTitle(plan)}</h3>
                <span className="text-label text-g-500">{priceText(plan, "month")}</span>
              </div>
              <p className="flex items-baseline gap-1.5">
                <b className="text-display-3 font-semibold text-blue tabular-nums">{feeRateText(feeBpsOf(plan))}</b>
                <span className="text-label text-g-600">per trade</span>
              </p>
              <p className="text-label text-pretty text-g-600">{PLAN_PITCHES[plan]}</p>
            </div>
          ))}
        </Reveal>
        <Reveal delay={120} className="flex justify-center">
          <Link to="/pricing" className={buttonVariants({ variant: "secondary", size: "lg", className: "group" })}>
            See every plan and the calculator
            <Icon
              name="arrow-right"
              size={16}
              className="transition-transform duration-base ease-brand group-hover:translate-x-0.5"
            />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
