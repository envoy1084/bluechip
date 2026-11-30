import { CopyIcon } from "@bluechip/ui/icons/copy-icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { useTimeout } from "usehooks-ts"

interface BrandColor {
  readonly name: string
  readonly hex: string
  readonly use: string
  /** Light enough that its label reads in ink rather than white. */
  readonly light?: boolean
}

// The theme's own values (`packages/ui/src/styles/theme.css`): the blue and its range, ink and the greys, the states.
const GROUPS: ReadonlyArray<{ readonly title: string; readonly colors: ReadonlyArray<BrandColor> }> = [
  {
    title: "Blue",
    colors: [
      { name: "bluechip blue", hex: "#2a5bff", use: "The brand, actions, the mark" },
      { name: "Blue high", hex: "#4c76ff", use: "Gradients' light end" },
      { name: "Blue deep", hex: "#1a3bc2", use: "Pressed, and depth on blue" },
      { name: "Blue 100", hex: "#e4eaff", use: "Selected, info", light: true },
      { name: "Blue 50", hex: "#f2f5ff", use: "Tints behind blue", light: true }
    ]
  },
  {
    title: "Neutrals",
    colors: [
      { name: "Ink", hex: "#0a0b0d", use: "Text and headings" },
      { name: "Grey 600", hex: "#5b616e", use: "Secondary text" },
      { name: "Grey 300", hex: "#b1b7c3", use: "Lines that need to show", light: true },
      { name: "Grey 100", hex: "#eef0f3", use: "Dividers, wells", light: true },
      { name: "Canvas", hex: "#fbfbfc", use: "The page", light: true }
    ]
  },
  {
    title: "States",
    colors: [
      { name: "Gain", hex: "#0b8043", use: "Up, filled, done" },
      { name: "Loss", hex: "#cc3519", use: "Down, stopped, failed" },
      { name: "Warn", hex: "#8a5f00", use: "Waiting, needs a look" }
    ]
  }
]

/** The palette by group; each swatch copies its hex. */
export function BrandColors() {
  return (
    <div className="grid gap-8">
      {GROUPS.map((group) => (
        <div key={group.title} className="grid gap-3">
          <h3 className="text-label font-semibold text-g-500">{group.title}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {group.colors.map((color) => <Swatch key={color.hex} color={color} />)}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Swatch({ color }: Readonly<{ color: BrandColor }>) {
  const [copied, setCopied] = useState(false)
  useTimeout(() => setCopied(false), copied ? 1400 : null)

  return (
    <li>
      <button
        type="button"
        aria-label={`Copy ${color.name}, ${color.hex}`}
        onClick={() => void navigator.clipboard.writeText(color.hex).then(() => setCopied(true))}
        className="group grid w-full cursor-pointer overflow-hidden rounded-lg bg-white text-left shadow-e1 transition-shadow duration-base hover:shadow-e3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
      >
        <span
          className={cn(
            "flex h-24 items-start justify-end p-2.5",
            color.light === true ? "text-g-600 shadow-[inset_0_-1px_0_var(--color-g-100)]" : "text-white/85"
          )}
          style={{ background: color.hex }}
        >
          <span
            className="opacity-0 transition-opacity duration-base group-hover:opacity-100 group-focus-visible:opacity-100 data-copied:opacity-100"
            data-copied={copied || undefined}
          >
            <CopyIcon copied={copied} />
          </span>
        </span>
        <span className="grid gap-0.5 px-3 py-2.5">
          <b className="text-label font-semibold">{color.name}</b>
          <span className="font-mono text-caption text-g-600 uppercase">{copied ? "Copied" : color.hex}</span>
          <span className="text-caption text-g-500">{color.use}</span>
        </span>
      </button>
    </li>
  )
}
