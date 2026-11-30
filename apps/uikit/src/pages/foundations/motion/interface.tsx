import { Price } from "@bluechip/ui/bluechip/price-change"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { ButtonCheck } from "@bluechip/ui/motion/button-check"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { Scramble } from "@bluechip/ui/motion/scramble"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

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
      name="Easing and duration"
      purpose="Quick and calm: things arrive fast and settle slowly, and leave faster than they came. Four curves, three durations."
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
        when="Every transition, through the classes (ease-brand duration-base), never a curve of its own. Animate transform and opacity; colour on hovers only."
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
      purpose="Numbers that change in place roll digit by digit, and a price flashes gain or loss for a moment as it moves (NumberFlow)."
      source="@bluechip/ui/motion/number-roll"
      usedIn={["agents", "automations", "stocks (Price)"]}
    >
      <InContext frame="phone" className="grid justify-items-center gap-3 text-center">
        <span className="text-caption-sm font-semibold tracking-[.06em] text-g-500 uppercase">Portfolio</span>
        <NumberRoll
          value={price * 68.8}
          format={formatMoney}
          className="text-[40px] leading-[1.2] font-semibold tracking-[-0.04em]"
        />
        <span className="inline-flex items-center gap-2.5 rounded-[12px] bg-white py-1.5 pr-2.5 pl-1.5 shadow-e1">
          <TickerChip symbol="NVDA" />
          <Price price={price} change={((price - 178.1) / 178.1) * 100} />
        </span>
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
        when="Balances, prices and counters that update while you look. Lists and receipts don't roll: their numbers are already settled."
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

export function TextMorphSection() {
  return (
    <KitSection
      name="Text morph"
      purpose="A label that changes in place morphs letter by letter, so a button's step reads as one control (torph). The check that ends it draws itself."
      source="@bluechip/ui/components/text-morph"
      usedIn={["agents", "intents", "stocks"]}
    >
      <StateSwitch
        states={BUY_STEPS.map((step, index) => ({
          label: ["Ready", "Preparing", "Signing", "Signed"][index] ?? step,
          render: () => (
            <InContext frame="sheet" className="grid">
              <Button size="lg" aria-busy={index === 1 || index === 2 || undefined}>
                {index === 3 ? <ButtonCheck /> : <Icon name="face-id" size={18} />}
                <TextMorph>{step}</TextMorph>
              </Button>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="A button or a pill whose words follow a flow: preparing, signing, signed. ButtonCheck is the check that replaces its icon at the end."
        props={[["children", "The text; a change morphs into the new words in 320 ms."], [
          "as",
          "The element to render."
        ]]}
        copy={["Each step says what's happening now, ending in what happened: “Signed with Face ID”."]}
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
      purpose="A heading that resolves from scrambled glyphs, left to right, once it scrolls into view. The landing's last call uses it."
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
        when="One heading per page, on the landing. Never on text people need to read quickly or in the app."
        props={[["text, duration", "The words and how long they take (900 ms on the landing)."]]}
        copy={["Under reduced motion the text is there from the start."]}
      />
    </KitSection>
  )
}
