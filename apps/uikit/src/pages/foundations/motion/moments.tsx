import { Button } from "@bluechip/ui/components/button"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { type Haptic, haptic, HAPTIC_EVENT } from "@bluechip/ui/lib/haptics"
import { ButterflyAssemble, type ButterflyAssembleHandle } from "@bluechip/ui/motion/butterfly-assemble"
import { Confetti } from "@bluechip/ui/motion/confetti"
import { Seal, type SealHandle } from "@bluechip/ui/motion/seal"
import { MomentScope, useMoment } from "@bluechip/ui/motion/sweep"
import { useEffect, useRef, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { AGENTS } from "../../primitives/examples.ts"

export function SealSection() {
  const seal = useRef<SealHandle>(null)

  return (
    <KitSection
      name="Seal"
      purpose="Pixels that land with weight into a seal with a check: the moment your passkey is saved."
      source="@bluechip/ui/motion/seal"
      usedIn={["auth"]}
    >
      <InContext frame="phone" className="grid justify-items-center gap-2 py-8 text-center">
        <Seal ref={seal} playing className="mb-1 size-[136px]" label="Passkey saved" />
        <b className="text-title-2 font-semibold">Your passkey is saved</b>
        <p className="text-body-sm text-g-600">You sign in and approve with Face ID from now on.</p>
        <Button variant="secondary" size="sm" onClick={() => seal.current?.play()}>
          <Icon name="refresh" size={14} />Again
        </Button>
      </InContext>
      <UsageNote
        when="Once, when Face ID makes something yours: the passkey on the welcome screen. Not for every approval."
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
  const [agent, setAgent] = useState(AGENTS[0]!)

  return (
    <KitSection
      name="Avatar reveal"
      purpose="A new agent's butterfly lands pixel by pixel and beats its wings twice, on the screen that says it's live. Every agent's butterfly is made from its id."
      source="@bluechip/ui/motion/butterfly-assemble"
      usedIn={["agents"]}
    >
      <InContext frame="sheet" className="grid justify-items-center gap-3 text-center">
        <ButterflyAssemble
          ref={fly}
          agentId={agent.id}
          label={`${agent.name}'s butterfly`}
          className="h-[132px] w-[180px]"
        />
        <b className="text-title-2 font-semibold">{agent.name} is live</b>
        <p className="text-body-sm text-g-600">Locked with Face ID until 24 Feb. Pause it any time.</p>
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
        when="Only on the new agent's done screen. Everywhere else the agent is its still AgentAvatar."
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
      purpose="A band of brand light passes over one card when its news is worth a beat: limits locked, a trade filled, cash arrived (glimm). Not used in the web app yet."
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
        when="Those three moments, once each, never for routine updates. Under reduced motion, or without WebGL, the change happens at once."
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
      purpose="A burst of chips with drag and gravity, once per account for a first. Not used in the web app yet."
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
        when="A first deposit or a first fill, once per account. Under reduced motion it isn't drawn: the words carry it."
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
      purpose="A tap back on phones for presses that matter (web-haptics), through Button's haptic prop or haptic(kind). Not used in the web app yet."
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
        when="success for the press that finishes something (Face ID done), nudge before a weighty one, error when a limit said no. Desktops have none."
        props={[["haptic(kind)", "Plays one and fires HAPTIC_EVENT, which this page shows."]]}
      />
    </KitSection>
  )
}
