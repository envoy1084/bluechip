import { Button } from "@bluechip/ui/components/button"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { ButtonCheck } from "@bluechip/ui/motion/button-check"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { Scramble } from "@bluechip/ui/motion/scramble"
import { useEffect, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"

const EASINGS = [
  ["ease-brand", "cubic-bezier(.19, 1, .22, 1)", "Everything that enters or moves: quick out, long settle."],
  ["ease-brand-in", "cubic-bezier(.55, 0, 1, .45)", "Exits: it speeds up as it leaves."],
  ["ease-in-out", "cubic-bezier(.65, 0, .35, 1)", "Things that move from one place to another and stay."],
  ["ease-spring", "linear(…), a small overshoot", "Checks and dots that pop in."]
] as const

const DURATIONS = [
  ["duration-fast", "120 ms", "Hovers, presses, colour"],
  ["duration-base", "200 ms", "Popovers, toggles, thumbs"],
  ["duration-slow", "320 ms", "Sheets, progress, a pop-in"]
] as const

export function EasingSection() {
  const [moved, setMoved] = useState(false)

  return (
    <KitSection
      name="Easing"
      purpose="Four curves and three durations."
      source="packages/ui/src/styles/theme.css"
      usedIn={["every feature"]}
    >
      <InContext className="grid gap-3">
        {EASINGS.map(([token]) => (
          <div key={token} className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4">
            <code className="font-mono text-[11.5px] text-g-700">{token}</code>
            <span className="relative h-7 rounded-full surface-well">
              <span
                className="absolute top-1 size-5 rounded-full bg-blue shadow-e2 transition-[left] duration-700 motion-reduce:transition-none"
                style={{ left: moved ? "calc(100% - 24px)" : "4px", transitionTimingFunction: `var(--${token})` }}
              />
            </span>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          className="justify-self-start"
          onClick={() => setMoved((value) => !value)}
        >
          <Icon name="play" size={14} />Move them
        </Button>
      </InContext>
      <dl className="grid divide-y divide-g-100 rounded-lg bg-white px-5 shadow-e1">
        {[...EASINGS, ...DURATIONS].map(([token, value, use]) => (
          <div
            key={token}
            className="grid gap-1 py-3 sm:grid-cols-[160px_260px_minmax(0,1fr)] sm:items-center sm:gap-6"
          >
            <dt>
              <code className="font-mono text-[11.5px] text-g-700">{token}</code>
            </dt>
            <dd className="font-mono text-caption text-g-600">{value}</dd>
            <dd className="text-label text-g-500">{use}</dd>
          </div>
        ))}
      </dl>
      <UsageNote
        when="Through the classes; transform and opacity."
        copy={["Anything that moves stops under prefers-reduced-motion (motion-reduce:), keeping its end state."]}
      />
    </KitSection>
  )
}

export function NumberRollSection() {
  const [price, setPrice] = useState(181.42)

  return (
    <KitSection
      name="Number roll"
      purpose="Numbers that roll as they change."
      source="@bluechip/ui/motion/number-roll"
      usedIn={["agents", "automations", "landing (pricing)", "stocks (Price)"]}
    >
      <InContext frame="phone" className="grid justify-items-center gap-3 text-center">
        <span className="text-caption-sm font-semibold tracking-[.06em] text-g-500 uppercase">Portfolio</span>
        <NumberRoll
          value={price * 68.8}
          format={formatMoney}
          className="text-[40px] leading-[1.2] font-semibold tracking-[-0.04em]"
        />
        <span className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPrice((value) => Math.round((value + 1.84) * 100) / 100)}
          >
            Up
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPrice((value) => Math.round((value - 2.31) * 100) / 100)}
          >
            Down
          </Button>
        </span>
      </InContext>
      <UsageNote
        when="Live balances, prices and counters."
        props={[
          ["value, format", "The number and how it reads (formatMoney, or Intl options)."],
          ["flash", "Tints it in the direction it moved for 900 ms; Price does it for you."]
        ]}
        copy={["Under reduced motion the digits swap at once; the colour still shows the direction."]}
      />
    </KitSection>
  )
}

const BUY_STEPS = ["Buy with Face ID", "Checking the price…", "Waiting for Face ID…", "Signed with Face ID"]

// Press it to run the buy's steps; each label morphs into the next.
function MorphingBuy() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (step === 0) return
    const timer = setTimeout(() => setStep((current) => (current + 1) % BUY_STEPS.length), step === 3 ? 1800 : 1000)
    return () => clearTimeout(timer)
  }, [step])

  return (
    <Button size="lg" aria-busy={step === 1 || step === 2 || undefined} onClick={() => step === 0 && setStep(1)}>
      {step === 3 ? <ButtonCheck /> : <Icon name="face-id" size={18} />}
      <TextMorph>{BUY_STEPS[step] ?? ""}</TextMorph>
    </Button>
  )
}

const SENTENCES = [
  "Waiting: Base isn't answering right now. It tries again at 14:30.",
  "Sent. Nvidia's shares are on their way to your account."
]

// A sentence longer than its box wraps between words, and still morphs.
function MorphingSentence() {
  const [sentence, setSentence] = useState(0)

  return (
    <button
      type="button"
      className="max-w-60 text-left text-body text-g-700"
      onClick={() => setSentence((current) => (current + 1) % SENTENCES.length)}
    >
      <TextMorph wrap>{SENTENCES[sentence] ?? ""}</TextMorph>
    </button>
  )
}

export function TextMorphSection() {
  return (
    <KitSection
      name="Text morph"
      purpose="Labels that morph through a flow."
      source="@bluechip/ui/components/text-morph"
      usedIn={["agents", "intents", "stocks"]}
    >
      <InContext frame="sheet" className="grid">
        <MorphingBuy />
      </InContext>
      <InContext frame="sheet" className="grid">
        <MorphingSentence />
      </InContext>
      <UsageNote
        when="Buttons and pills with steps."
        props={[["children", "The text; a change morphs into the new words in 320 ms."], [
          "as",
          "The element to render."
        ]]}
        copy={[
          "Each step says what's happening now, ending in what happened: “Signed with Face ID”.",
          "A sentence longer than its box wraps between words; press the second to see one morph."
        ]}
      />
    </KitSection>
  )
}

const LINES = ["Your money, your rules.", "Agents that keep to your limits.", "Start with Face ID."]

export function ScrambleSection() {
  const [line, setLine] = useState(0)

  return (
    <KitSection
      name="Scramble"
      purpose="A heading that resolves from glyphs."
      source="@bluechip/ui/motion/scramble"
      usedIn={["landing"]}
    >
      <InContext frame="page" className="grid justify-items-center gap-4 px-6 py-12 text-center">
        <h3 className="text-[clamp(26px,3.4vw,36px)] leading-[1.15] font-semibold tracking-[-0.035em]">
          <Scramble key={line} text={LINES[line % LINES.length] ?? ""} duration={900} />
        </h3>
        <Button variant="secondary" size="sm" onClick={() => setLine((value) => value + 1)}>
          <Icon name="refresh" size={14} />Next line
        </Button>
      </InContext>
      <UsageNote
        when="One per page, on the landing."
        props={[["text, duration", "The words and how long they take (900 ms on the landing)."]]}
        copy={["Under reduced motion the text is there from the start."]}
      />
    </KitSection>
  )
}
