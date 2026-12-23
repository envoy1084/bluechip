import { Button } from "@bluechip/ui/components/button"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { type Haptic, haptic, HAPTIC_EVENT } from "@bluechip/ui/lib/haptics"
import { ButterflyAssemble, type ButterflyAssembleHandle } from "@bluechip/ui/motion/butterfly-assemble"
import { Confetti } from "@bluechip/ui/motion/confetti"
import { Seal, type SealHandle } from "@bluechip/ui/motion/seal"
import { MomentScope, useMoment } from "@bluechip/ui/motion/sweep"
import { useEffect, useRef, useState } from "react"
import { ExportActions } from "../../../kit/export/ExportActions.tsx"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { AGENTS } from "../../primitives/examples.ts"

export function SealSection() {
  const seal = useRef<SealHandle>(null)
  const holder = useRef<HTMLDivElement>(null)

  return (
    <KitSection
      name="Seal"
      purpose="A pixel seal for a saved passkey."
      source="@bluechip/ui/motion/seal"
      usedIn={["auth"]}
    >
      <InContext frame="phone" className="grid justify-items-center gap-2 py-8 text-center">
        <div ref={holder} className="mb-1">
          <Seal ref={seal} playing className="size-[136px]" label="Passkey saved" />
        </div>
        <span className="flex flex-wrap items-center justify-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => seal.current?.play()}>
            <Icon name="refresh" size={14} />Again
          </Button>
          <ExportActions
            name="seal"
            source="canvas"
            target={holder}
            motion={{ seconds: 3, replay: () => seal.current?.play() }}
          />
        </span>
      </InContext>
      <UsageNote
        when="Once, on the welcome screen."
        props={[["playing", "Plays when it mounts."], ["ref.play()", "Plays it again."], [
          "label",
          "What screen readers hear."
        ]]}
        copy={["Under reduced motion it's the finished seal with its check."]}
      />
    </KitSection>
  )
}

export function ButterflySection() {
  const fly = useRef<ButterflyAssembleHandle>(null)
  const holder = useRef<HTMLDivElement>(null)
  const [agent, setAgent] = useState(AGENTS[0]!)

  return (
    <KitSection
      name="Avatar reveal"
      purpose="A new agent's butterfly lands."
      source="@bluechip/ui/motion/butterfly-assemble"
      usedIn={["agents"]}
    >
      <InContext frame="sheet" className="grid justify-items-center gap-3 text-center">
        <div ref={holder}>
          <ButterflyAssemble
            ref={fly}
            seed={agent.id}
            label={`${agent.name}'s butterfly`}
            className="h-[132px] w-[180px]"
          />
        </div>
        <ExportActions
          name={`butterfly-${agent.name.toLowerCase().replaceAll(" ", "-")}`}
          source="canvas"
          target={holder}
          motion={{ seconds: 3, replay: () => fly.current?.play() }}
        />
        <span className="flex flex-wrap justify-center gap-1.5">
          {AGENTS.map((candidate) => (
            <Button
              key={candidate.id}
              variant={candidate.id === agent.id ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={candidate.id === agent.id}
              onClick={() => {
                setAgent(candidate)
                fly.current?.play()
              }}
            >
              {candidate.name}
            </Button>
          ))}
        </span>
      </InContext>
      <UsageNote
        when="Only on the agent's done screen."
        props={[["agentId", "The same id draws the same butterfly everywhere."], ["ref.play()", "Lands it again."]]}
      />
    </KitSection>
  )
}

const MOMENTS = [
  ["Tech picker's new rules are locked", "They apply to its next trade.", "lock"],
  ["Bought $150.00 of Nvidia", "It's in your portfolio.", "check"],
  ["$500.00 arrived", "From 0x12ab…9f3e on Base.", "wallet"]
] as const

export function SweepSection() {
  const { ref, play } = useMoment()
  const [index, setIndex] = useState(0)
  const [title, text, icon] = MOMENTS[index] ?? MOMENTS[0]

  return (
    <KitSection
      name="Moment sweep"
      purpose="A band of light over big news. Not in the web app yet."
      source="@bluechip/ui/motion/sweep"
      usedIn={[]}
    >
      <InContext frame="sheet" className="grid justify-items-center gap-4">
        <div className="relative grid w-full justify-items-center gap-1.5 rounded-lg bg-white px-5 py-6 text-center shadow-e2">
          <span className="mb-1 grid size-11 place-items-center rounded-[14px] surface-primary">
            <Icon name={icon} size={20} />
          </span>
          <b className="text-body font-semibold">
            <TextMorph>{title}</TextMorph>
          </b>
          <span className="text-label text-g-600">{text}</span>
          <MomentScope ref={ref} />
        </div>
        <span className="flex flex-wrap justify-center gap-1.5">
          {["Rules locked", "Trade filled", "Cash arrived"].map((label, at) => (
            <Button
              key={label}
              variant="secondary"
              size="xs"
              onClick={() => play(() => setIndex(at))}
            >
              {label}
            </Button>
          ))}
        </span>
      </InContext>
      <UsageNote
        when="Rules locked, trade filled, cash arrived."
        props={[
          ["useMoment()", "A ref for the card's MomentScope and play(change), which makes the change under the band."],
          ["MomentScope", "Last inside a card that's position: relative; it never takes space or a press."]
        ]}
      />
    </KitSection>
  )
}

export function ConfettiSection() {
  const [burst, setBurst] = useState(0)

  return (
    <KitSection
      name="Confetti"
      purpose="A burst of chips for a first. Not in the web app yet."
      source="@bluechip/ui/motion/confetti"
      usedIn={[]}
    >
      <InContext frame="page" className="relative grid h-[260px] place-items-center">
        <div className="relative z-[1] mx-5 flex max-w-[320px] items-start gap-3 rounded-lg bg-white px-[18px] py-4 shadow-e2">
          <span className="grid size-8 flex-none place-items-center rounded-[9px] bg-gain-wash text-gain">
            <Icon name="check-circle" size={18} />
          </span>
          <span className="grid gap-0.5">
            <strong className="text-body-sm font-semibold">Your first cash arrived</strong>
            <span className="text-label text-g-600">$500.00 is ready to trade.</span>
          </span>
        </div>
        {burst > 0 ? <Confetti key={burst} y={0.55} /> : null}
        <Button
          variant="secondary"
          size="sm"
          className="absolute top-3 right-3"
          onClick={() => setBurst((value) => value + 1)}
        >
          <Icon name="play" size={14} />Burst
        </Button>
      </InContext>
      <UsageNote
        when="Once per account."
        props={[["x, y", "Where it bursts, as a share of the area."], [
          "count, colors",
          "How many chips, in which colours."
        ]]}
      />
    </KitSection>
  )
}

const HAPTICS: ReadonlyArray<readonly [Haptic, string]> = [
  ["tap", "Tap"],
  ["select", "Select"],
  ["success", "Success"],
  ["nudge", "Nudge"],
  ["error", "Error"]
]

export function HapticsSection() {
  const [played, setPlayed] = useState<Haptic | null>(null)
  useEffect(() => {
    const show = (event: Event) => setPlayed((event as CustomEvent<Haptic>).detail)
    window.addEventListener(HAPTIC_EVENT, show)
    return () => window.removeEventListener(HAPTIC_EVENT, show)
  }, [])

  return (
    <KitSection
      name="Haptics"
      purpose="A tap back on phones. Not in the web app yet."
      source="@bluechip/ui/lib/haptics"
      usedIn={[]}
    >
      <InContext frame="phone" className="grid justify-items-center gap-3">
        <output className="min-h-5 text-label font-[550] text-g-700">
          <TextMorph>{played === null ? "Nothing played yet" : `Played ${played}`}</TextMorph>
        </output>
        <span className="flex flex-wrap justify-center gap-1.5">
          {HAPTICS.map(([kind, label]) => (
            <Button key={kind} variant="secondary" size="xs" onClick={() => haptic(kind)}>{label}</Button>
          ))}
        </span>
      </InContext>
      <UsageNote
        when="Presses that finish something."
        props={[["haptic(kind)", "Plays one and fires HAPTIC_EVENT, which this page shows."]]}
      />
    </KitSection>
  )
}
