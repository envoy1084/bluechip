import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { DotGrid } from "@bluechip/ui/motion/dot-grid"
import { Halftone, type HalftoneSceneName } from "@bluechip/ui/motion/halftone"
import { useRef, useState } from "react"
import { ExportActions } from "../../../kit/export/ExportActions.tsx"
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
    used: "The pricing page's last call to start, on blue.",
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
  const holder = useRef<HTMLDivElement>(null)
  const replay = () => setRun((value) => value + 1)

  return (
    <InContext frame="page" className="grid">
      <div ref={holder} className="relative h-[300px] overflow-hidden">
        <Halftone key={run} scene={entry.scene} className="absolute inset-0 size-full" />
        {entry.replays === true ?
          (
            <Button
              variant="secondary"
              size="sm"
              className="absolute top-3 right-3"
              aria-label={`Play ${entry.label} again`}
              onClick={replay}
            >
              <Icon name="refresh" size={14} />Again
            </Button>
          ) :
          null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-g-100 py-2 pr-3 pl-5">
        <b className="text-label font-semibold">{entry.label}</b>
        <ExportActions
          name={`halftone-${entry.scene}`}
          source="canvas"
          target={holder}
          motion={entry.replays === true ? { seconds: 6, replay } : { seconds: 6 }}
        />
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
      name="Halftone"
      purpose="bluechip's art, in line halftone."
      source="@bluechip/ui/motion/halftone"
      usedIn={["auth", "landing", "stocks"]}
    >
      <StateSwitch
        label="Scene"
        states={SCENES.map((entry) => ({ label: entry.label, render: () => <Scene entry={entry} /> }))}
      />
      <UsageNote
        when="One per screen, as its art."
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
  const holder = useRef<HTMLDivElement>(null)

  return (
    <KitSection
      name="Dot grid"
      purpose="Dots that ripple under the pointer. Not in the web app yet."
      source="@bluechip/ui/motion/dot-grid"
      usedIn={[]}
    >
      <InContext frame="page" className="grid">
        <div ref={holder} className="relative h-[240px]">
          <DotGrid cell={14} gap={4} />
          <span className="pointer-events-none absolute bottom-2.5 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-caption text-g-500 shadow-hair">
            <Icon name="hand" size={14} />Move or tap
          </span>
        </div>
        <div className="flex justify-end border-t border-g-100 px-3 py-2">
          <ExportActions name="dot-grid" source="canvas" target={holder} motion={{ seconds: 5 }} />
        </div>
      </InContext>
      <UsageNote
        when="A quiet ground for an empty page."
        props={[["cell, gap", "Dot size and spacing."], [
          "accent, threshold",
          "The colour dots take near the pointer, and how near."
        ]]}
      />
    </KitSection>
  )
}
