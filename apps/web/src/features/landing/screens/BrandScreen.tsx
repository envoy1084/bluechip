import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Icon } from "@bluechip/ui/icons/icon"
import type { ReactNode } from "react"
import { BrandColors } from "../components/brand/BrandColors.tsx"
import { BrandLogos } from "../components/brand/BrandLogos.tsx"
import { LandingFooter } from "../components/LandingFooter.tsx"
import { LandingNav } from "../components/LandingNav.tsx"
import { Reveal } from "../components/Reveal.tsx"
import { SectionIntro } from "../components/SectionIntro.tsx"

const SECTIONS = [
  { id: "logo", label: "Logo" },
  { id: "colors", label: "Colors" },
  { id: "type", label: "Type" }
] as const

const DONTS: ReadonlyArray<string> = [
  "Recolor the mark, outline it or add effects",
  "Stretch, rotate or crop it",
  "Set the wordmark in another typeface or in capitals",
  "Put the blue mark on a busy photo or a dark color"
]

const SAMPLES: ReadonlyArray<readonly [label: string, className: string, text: string]> = [
  ["Display, 600", "text-[clamp(40px,6vw,64px)] leading-[1] font-semibold tracking-[-0.045em]", "Agents trade stocks."],
  ["Title, 600", "text-[28px] leading-[1.12] font-semibold tracking-[-0.035em]", "You set the limits."],
  ["Body, 400", "text-body-lg text-g-700", "Each trade is quoted everywhere its rules allow."],
  ["Figures, tabular", "text-[28px] font-semibold tracking-[-0.02em] tabular-nums", "$1,204.56  +2.41%"]
]

/** A section of the brand page: its anchor, kicker, heading and lead, then its content. */
function BrandSection(
  { id, kicker, title, lead, children }: Readonly<
    { id: string; kicker: string; title: string; lead: ReactNode; children: ReactNode }
  >
) {
  return (
    <section id={id} aria-labelledby={`brand-${id}`} className="grid scroll-mt-24 gap-8">
      <SectionIntro kicker={kicker} title={<span id={`brand-${id}`}>{title}</span>}>{lead}</SectionIntro>
      <Reveal delay={100}>{children}</Reveal>
    </section>
  )
}

/**
 * `/brand`: the logo, colors and type, each ready to download or copy. Made from the same components the app draws, so it never drifts from them.
 */
export function BrandScreen() {
  return (
    <div data-page="brand" className="min-h-dvh bg-white text-ink">
      <LandingNav />
      <main className="px-4 sm:px-6">
        <header className="mx-auto grid max-w-[1200px] gap-6 pt-32 pb-12 sm:pt-40">
          <span className="grid size-16 place-items-center rounded-[18px] bg-[linear-gradient(160deg,var(--color-blue-hi),var(--color-blue)_55%,var(--color-blue-lo))] shadow-e3">
            <LogoMark size={34} className="text-white" />
          </span>
          <h1 className="max-w-[16ch] text-[clamp(40px,6vw,72px)] leading-[1] font-semibold tracking-[-0.05em]">
            The bluechip brand
          </h1>
          <p className="max-w-[56ch] text-body-lg text-g-600">
            Our logo, colors and type, ready to use. Click any of them to download or copy it.
          </p>
          <nav aria-label="Brand sections" className="flex flex-wrap gap-2">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="rounded-full bg-g-50 px-3.5 py-1.5 text-label font-medium text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-100)] transition-colors duration-base hover:bg-g-100 hover:text-ink"
              >
                {section.label}
              </a>
            ))}
          </nav>
        </header>

        <div className="mx-auto grid max-w-[1200px] gap-24 pb-28">
          <BrandSection
            id="logo"
            kicker="Logo"
            title="The rising chip"
            lead="A chip with a line rising through it. Give it clear space of half its height, and keep it at 16 pixels or more."
          >
            <div className="grid gap-6">
              <BrandLogos />
              <div className="grid gap-2 rounded-xl bg-g-50 p-5">
                <b className="text-label font-semibold text-g-700">Please don't</b>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {DONTS.map((dont) => (
                    <li key={dont} className="flex items-start gap-2 text-body-sm text-g-600">
                      <Icon name="close" size={14} className="mt-1 shrink-0 text-loss" />
                      {dont}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </BrandSection>

          <BrandSection
            id="colors"
            kicker="Colors"
            title="Mostly white, one blue"
            lead="Blue is for the brand and what you can press. Green and red only ever mean up and down, done and stopped."
          >
            <BrandColors />
          </BrandSection>

          <BrandSection
            id="type"
            kicker="Type"
            title="Inter, set tight"
            lead={
              <>
                Headings at 600 and tracked in, body at 400, figures tabular so they line up.{" "}
                <a
                  href="https://rsms.me/inter/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-blue hover:underline"
                >
                  Get Inter<Icon name="arrow-up-right" size={14} />
                </a>
              </>
            }
          >
            <ul className="grid overflow-hidden rounded-xl bg-white shadow-e2">
              {SAMPLES.map(([label, className, text]) => (
                <li
                  key={label}
                  className="grid gap-2 border-b border-g-100 px-5 py-6 last:border-b-0 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-baseline sm:gap-6"
                >
                  <span className="text-label text-g-500">{label}</span>
                  <span className={className}>{text}</span>
                </li>
              ))}
            </ul>
          </BrandSection>
        </div>
      </main>
      <LandingFooter />
    </div>
  )
}
