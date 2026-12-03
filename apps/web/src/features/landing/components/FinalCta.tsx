import { buttonVariants } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Halftone, type HalftoneSceneName, type Palette } from "@bluechip/ui/motion/halftone"
import { Scramble } from "@bluechip/ui/motion/scramble"
import { AppLink } from "../../../components/AppLink.tsx"
import { track } from "../../../lib/analytics.ts"
import { useInView } from "../hooks/useInView.ts"

// The halftone's inks turned inside out for the blue panel: the darker a cell, the closer to white.
const ON_BLUE: Palette = ["#4c76ff", "#7f9dff", "#c6d3ff", "#ffffff"]

/**
 * The last word, on a panel of brand blue: the line resolves out of glyphs as it arrives, and a white halftone scene
 * (the butterflies, one per agent, on the home page) moves beside the way in.
 */
export function FinalCta(
  {
    title = "Your agents are waiting.",
    text = "Make your account with Face ID in seconds. Add cash when you're ready.",
    scene = "butterflies",
    section = "final"
  }: Readonly<{ title?: string; text?: string; scene?: HalftoneSceneName; section?: string }>
) {
  const { ref: root, isIntersecting: seen } = useInView()

  return (
    <section aria-labelledby="landing-final" className="bg-white px-4 py-20 sm:px-6 sm:py-28">
      <div
        ref={root}
        className="relative mx-auto grid max-w-[1200px] items-center overflow-hidden rounded-[32px] bg-[radial-gradient(ellipse_80%_90%_at_80%_50%,var(--color-blue-hi),var(--color-blue)_55%,var(--color-blue-deep))] text-white shadow-e4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        <div className="relative z-10 grid justify-items-center gap-6 px-6 py-14 text-center sm:px-12 lg:justify-items-start lg:py-20 lg:text-left">
          <h2
            id="landing-final"
            className="max-w-[12ch] text-[clamp(38px,5.6vw,68px)] leading-[1] font-semibold tracking-[-0.05em]"
          >
            {seen ? <Scramble text={title} duration={900} /> : title}
          </h2>
          <p className="max-w-[34ch] text-body-lg text-blue-100">
            {text}
          </p>
          <div className="flex w-full flex-col gap-2.5 min-[440px]:w-auto min-[440px]:flex-row">
            <AppLink
              to="/welcome"
              className={buttonVariants({ size: "lg", variant: "secondary", className: "group" })}
              onClick={() => track({ _tag: "landing_cta_clicked", cta: "get_started", section })}
            >
              Get started
              <Icon
                name="arrow-right"
                size={16}
                className="transition-transform duration-base ease-brand group-hover:translate-x-0.5"
              />
            </AppLink>
          </div>
        </div>
        <div aria-hidden className="relative h-[260px] sm:h-[320px] lg:h-full lg:min-h-[440px]">
          <Halftone scene={scene} palette={ON_BLUE} cell={9} className="absolute inset-0 size-full" />
        </div>
      </div>
    </section>
  )
}
