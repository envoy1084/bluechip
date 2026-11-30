import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { EasingSection, NumberRollSection, ScrambleSection, TextMorphSection } from "./motion/interface.tsx"
import { ButterflySection, ConfettiSection, HapticsSection, SealSection, SweepSection } from "./motion/moments.tsx"
import { DotGridSection, HalftoneSection } from "./motion/scenes.tsx"

const REDUCED: ReadonlyArray<readonly [what: string, still: string]> = [
  ["Halftone scenes, dot grid", "One composed still frame, chosen per scene. No pointer response."],
  ["Seal, avatar reveal", "The finished picture, drawn at once."],
  ["Number roll", "Digits change in place; the up or down colour stays on the text."],
  ["Text morph, scramble", "The new words at once."],
  ["Moment sweep", "No band; the change is made at once, as without WebGL."],
  ["Confetti", "Not drawn. The words say it."],
  ["Transitions (ease-brand, pop-in)", "End states without movement (motion-reduce:)."]
]

export function MotionPage() {
  return (
    <KitPage
      title="Motion"
      intro="Calm by default, so the moments that matter, a passkey saved or an agent going live, are the ones you notice. Numbers roll, labels morph, and bluechip's art moves in line halftone."
    >
      <EasingSection />
      <NumberRollSection />
      <TextMorphSection />
      <HalftoneSection />
      <SealSection />
      <ButterflySection />
      <ScrambleSection />
      <SweepSection />
      <ConfettiSection />
      <DotGridSection />
      <HapticsSection />
      <KitSection
        name="Reduced motion"
        purpose="When a device asks for reduced motion, every animation keeps its meaning without the movement."
        source="@bluechip/ui/motion/use-reduced-motion"
        usedIn={["every animation"]}
      >
        <InContext frame="page">
          <table className="w-full border-collapse text-body-sm">
            <thead>
              <tr className="bg-g-50 text-left text-caption font-semibold text-g-500">
                <th scope="col" className="border-b border-g-100 px-[18px] py-3">Animation</th>
                <th scope="col" className="border-b border-g-100 px-[18px] py-3">With reduced motion</th>
              </tr>
            </thead>
            <tbody>
              {REDUCED.map(([what, still]) => (
                <tr key={what} className="border-b border-g-100 last:border-0">
                  <td className="px-[18px] py-3 text-ink">{what}</td>
                  <td className="px-[18px] py-3 text-g-600">{still}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </InContext>
        <UsageNote when="Anything new that moves gets a still state here before it ships. Read it with prefersReducedMotion or useReducedMotion." />
      </KitSection>
    </KitPage>
  )
}
