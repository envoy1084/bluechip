// The landing's top: the bar, the hero, the band of stocks and how it works (`LandingNav`, `Hero`, `TickerBand`,
// `HowItWorks`, `SectionIntro` in the web's landing feature). The web's rise and drift animations are left still here.
import { Logo } from "@bluechip/ui/bluechip/logo"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { buttonVariants } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { TICKERS } from "@bluechip/ui/lib/tickers"
import { Halftone } from "@bluechip/ui/motion/halftone"
import type { ReactNode } from "react"

export const LANDING_SECTIONS = [
  { id: "how", label: "How it works" },
  { id: "limits", label: "Limits" },
  { id: "agents", label: "Agents" },
  { id: "automations", label: "Automations" },
  { id: "safety", label: "Safety" },
  { id: "faq", label: "FAQ" }
] as const

/** A landing section's kicker, heading and lead. */
export function SectionIntro({ kicker, title, children, align = "start" }: {
  readonly kicker: string
  readonly title: ReactNode
  readonly children?: ReactNode
  readonly align?: "start" | "center"
}) {
  return (
    <div className={cn("grid gap-3.5", align === "center" && "justify-items-center text-center")}>
      <span className="inline-flex items-center gap-2 text-label font-semibold text-blue before:size-1.5 before:rounded-[1.5px] before:bg-blue">
        {kicker}
      </span>
      <h2 className="max-w-[18ch] text-[clamp(32px,4.6vw,52px)] leading-[1.02] font-semibold tracking-[-0.045em] text-balance">
        {title}
      </h2>
      {children === undefined ? null : <p className="max-w-[56ch] text-body-lg text-pretty text-g-600">{children}</p>}
    </div>
  )
}

/** The bar over the page: the lockup, the sections, then Sign in and Get started (Open bluechip once signed in). */
export function LandingNav({ signedIn = false }: { readonly signedIn?: boolean }) {
  return (
    <header className="bg-white/80 shadow-[0_1px_0_rgba(10,11,13,.06)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
        <Logo size={24} />
        <nav aria-label="Sections" className="hidden items-center gap-0.5 md:flex">
          {LANDING_SECTIONS.map((section) => (
            <a
              key={section.id}
              href="#screen"
              className="rounded-sm px-3 py-1.5 text-label font-medium text-g-600 transition-colors duration-base hover:bg-g-100/70 hover:text-ink"
            >
              {section.label}
            </a>
          ))}
        </nav>
        {signedIn ?
          (
            <a href="#screen" className={buttonVariants({ size: "sm" })}>
              Open bluechip<Icon name="arrow-right" size={14} />
            </a>
          ) :
          (
            <div className="flex items-center gap-1.5">
              <a href="#screen" className={buttonVariants({ variant: "ghost", size: "sm" })}>Sign in</a>
              <a href="#screen" className={buttonVariants({ size: "sm" })}>Get started</a>
            </div>
          )}
      </div>
    </header>
  )
}

/** The first screen: the warp in halftone behind the promise and the way in. */
export function Hero() {
  return (
    <section
      aria-label="bluechip"
      className="relative isolate grid min-h-[560px] place-items-center overflow-hidden bg-white px-4"
    >
      <Halftone scene="warp" cell={10} className="absolute inset-0 -z-20 size-full" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_46%_38%_at_50%_50%,#fff_0%,rgba(255,255,255,.9)_45%,transparent_100%)] max-sm:bg-[radial-gradient(ellipse_90%_42%_at_50%_50%,#fff_0%,rgba(255,255,255,.9)_55%,transparent_100%)]"
      />
      <div className="grid justify-items-center gap-9 text-center">
        <h1 className="grid text-[clamp(46px,9vw,112px)] leading-[.94] font-semibold tracking-[-0.06em]">
          <span className="block">Agents trade stocks.</span>
          <span className="block pb-[.06em] text-blue">You set the limits.</span>
        </h1>
        <div className="flex w-full flex-col gap-2.5 min-[440px]:w-auto min-[440px]:flex-row">
          <a href="#screen" className={buttonVariants({ size: "lg" })}>
            Get started<Icon name="arrow-right" size={16} />
          </a>
          <a href="#screen" className={buttonVariants({ size: "lg", variant: "secondary" })}>How it works</a>
        </div>
      </div>
    </section>
  )
}

/** Every stock bluechip trades, under the hero. On the site it drifts past. */
export function TickerBand() {
  return (
    <section aria-label="The stocks you can trade" className="border-y border-g-100 bg-white py-4">
      <ul className="flex gap-3 overflow-x-auto px-4 [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
        {TICKERS.map((ticker) => (
          <li
            key={ticker.symbol}
            className="inline-flex shrink-0 items-center gap-2.5 rounded-md bg-g-50 py-1.5 pr-4 pl-1.5 shadow-[inset_0_0_0_1px_var(--color-g-100)]"
          >
            <TickerChip symbol={ticker.symbol} />
            <span className="text-label font-medium whitespace-nowrap text-g-700">{ticker.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const STEPS: ReadonlyArray<{ readonly art: IllustrationName; readonly title: string; readonly text: string }> = [
  { art: "passkey", title: "Sign up with Face ID", text: "No password. No seed phrase." },
  { art: "wallet", title: "Add cash", text: "Send USDC to your account." },
  { art: "butterfly", title: "Hire an agent", text: "Pick what it trades and how much." },
  { art: "rising-chip", title: "Let it trade", text: "It asks you before big trades." }
]

/** Four steps from arriving to an agent at work, each on a plate with its pixel object. */
export function HowItWorks() {
  return (
    <section aria-label="How it works" className="bg-white px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] gap-12">
        <SectionIntro kicker="How it works" title="Four steps, two minutes" />
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid">
              <div className="grid content-start overflow-hidden rounded-2xl bg-white shadow-e2 transition-[translate,box-shadow] duration-slow ease-brand hover:-translate-y-1 hover:shadow-e3">
                <div className="relative grid h-[180px] place-items-center bg-[radial-gradient(circle_at_50%_55%,var(--color-blue-50),#fff_72%)]">
                  <span className="absolute top-4 left-5 font-pixel text-[22px] font-extrabold text-blue-200">
                    {index + 1}
                  </span>
                  <Illustration name={step.art} size={100} aria-hidden />
                </div>
                <div className="grid gap-1 px-5 pt-4 pb-5">
                  <h3 className="text-title-3 font-semibold">{step.title}</h3>
                  <p className="text-body-sm text-g-600">{step.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
