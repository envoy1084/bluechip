import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { DotGrid } from "@bluechip/ui/motion/dot-grid"
import { Halftone, type HalftoneSceneName } from "@bluechip/ui/motion/halftone"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

interface SceneEntry {
  readonly scene: HalftoneSceneName
  readonly label: string
  readonly used: string
  readonly still: string
  /** Plays once from the start, so it gets a Replay. */
  readonly replays?: boolean
}

const SCENES: ReadonlyArray<SceneEntry> = [
  {
    scene: "warp",
    label: "Warp",
    used: "The landing's hero.",
    still: "Streaks frozen mid-flight."
  },
  {
    scene: "logo",
    label: "Rising chip",
    used: "The welcome screen, before you make your passkey.",
    still: "The chip, tilted, its glint resting on the line."
  },
  {
    scene: "clouds",
    label: "Clouds",
    used: "The stocks page while prices are paused for the weekend or a holiday.",
    still: "A still night sky with the moon."
  },
  {
    scene: "butterflies",
    label: "Butterflies",
    used: "The landing's last call to start, on blue.",
    still: "Butterflies at rest, wings open."
  },
  {
    scene: "coin",
    label: "Chip spin",
    used: "Not used in the web app yet.",
    still: "The chip with three chips frozen on their orbit."
  },
  {
    scene: "market",
    label: "Market settling",
    used: "Not used in the web app yet.",
    still: "Bars at their settled heights."
  },
  {
    scene: "garden",
    label: "Garden bloom",
    used: "Not used in the web app yet.",
    still: "The garden in full bloom.",
    replays: true
  },
  {
    scene: "blocked",
    label: "Blocked",
    used: "Not used in the web app yet.",
    still: "The moment of impact, the fence flashing.",
    replays: true
  }
]

function Scene({ entry }: { readonly entry: SceneEntry }) {
  const [run, setRun] = useState(0)

  return (
    <InContext frame="page" className="grid">
      <div className="relative h-[300px] overflow-hidden">
        <Halftone key={run} scene={entry.scene} className="absolute inset-0 size-full" />
        {entry.replays === true ?
          (
            <Button
              variant="secondary"
              size="sm"
              className="absolute top-3 right-3"
              aria-label={`Play ${entry.label} again`}
              onClick={() => setRun((value) => value + 1)}
            >
              <Icon name="refresh" size={14} />Again
            </Button>
          ) :
          null}
      </div>
      <dl className="grid gap-1 border-t border-g-100 px-5 py-4 text-label sm:grid-cols-[120px_minmax(0,1fr)]">
        <dt className="text-g-500">Where</dt>
        <dd>{entry.used}</dd>
        <dt className="text-g-500">Reduced motion</dt>
        <dd>{entry.still}</dd>
      </dl>
    </InContext>
  )
}

export function HalftoneSection() {
  return (
    <KitSection
      name="Halftone scenes"
      purpose="bluechip's art in motion: line halftone, each cell a capsule of four thicknesses and four inks drawn from a greyscale scene. Calm loops for ambient moments; they pause off screen and answer the pointer."
      source="@bluechip/ui/motion/halftone"
      usedIn={["auth", "landing", "stocks"]}
    >
      <StateSwitch
        label="Scene"
        states={SCENES.map((entry) => ({ label: entry.label, render: () => <Scene entry={entry} /> }))}
      />
      <UsageNote
        when="One per screen, as its art: a hero, a banner, a welcome. Never behind text you must read without a solid card in front."
        props={[
          ["scene", "warp, logo, clouds, butterflies, coin, market, garden, blocked, or a scene of your own."],
          ["cell", "Cell size in px; smaller is finer (the hero's 10, a banner's default)."],
          ["palette", "Inks for a coloured ground, like ON_BLUE on the landing's blue."],
          [
            "still, interactive",
            "One composed frame (always under reduced motion); off for art that shouldn't follow the pointer."
          ]
        ]}
      />
    </KitSection>
  )
}

export function DotGridSection() {
  return (
    <KitSection
      name="Dot grid"
      purpose="A field of dots that ripples under the pointer and springs back. Not used in the web app yet."
      source="@bluechip/ui/motion/dot-grid"
      usedIn={[]}
    >
      <InContext frame="page" className="relative h-[240px]">
        <DotGrid cell={14} gap={4} />
        <span className="pointer-events-none absolute bottom-2.5 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-caption text-g-500 shadow-hair">
          <Icon name="hand" size={14} />Move or tap
        </span>
      </InContext>
      <UsageNote
        when="A quiet ground for an empty page or an onboarding step. Under reduced motion it's a still noise field."
        props={[["cell, gap", "Dot size and spacing."], [
          "accent, threshold",
          "The colour dots take near the pointer, and how near."
        ]]}
      />
    </KitSection>
  )
}
