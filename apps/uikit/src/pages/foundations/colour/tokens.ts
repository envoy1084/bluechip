// The colour tokens of `packages/ui/src/styles/theme.css`, by name, with the utility that paints each one spelled out
// so Tailwind emits it. The hex values are copied from the theme for reading; the swatches paint the real token.

export interface Swatch {
  readonly token: string
  readonly hex: string
  readonly className: string
  readonly use?: string
}

export const BRAND: ReadonlyArray<Swatch> = [
  { token: "blue", hex: "#2a5bff", className: "bg-blue", use: "Primary actions, links, the logo" },
  { token: "blue-hi", hex: "#4c76ff", className: "bg-blue-hi", use: "Top of the primary gradient" },
  { token: "blue-lo", hex: "#1f48e6", className: "bg-blue-lo" },
  { token: "blue-deep", hex: "#1a3bc2", className: "bg-blue-deep", use: "The app icon's shadow" },
  { token: "blue-200", hex: "#c6d3ff", className: "bg-blue-200" },
  { token: "blue-100", hex: "#e4eaff", className: "bg-blue-100" },
  { token: "blue-50", hex: "#f2f5ff", className: "bg-blue-50", use: "Picked rows, tinted tiles" },
  { token: "cerulean", hex: "#3c8aff", className: "bg-cerulean" },
  { token: "yellow", hex: "#ffd12f", className: "bg-yellow" },
  { token: "yellow-soft", hex: "#fff4c7", className: "bg-yellow-soft" },
  { token: "green", hex: "#66c800", className: "bg-green" },
  { token: "lime", hex: "#b6f569", className: "bg-lime" },
  { token: "red", hex: "#fc401f", className: "bg-red" },
  { token: "pink", hex: "#fea8cd", className: "bg-pink" },
  { token: "tan", hex: "#b8a581", className: "bg-tan" },
  { token: "lilac", hex: "#cd99fd", className: "bg-lilac" }
]

export const NEUTRALS: ReadonlyArray<Swatch> = [
  { token: "white", hex: "#ffffff", className: "bg-white", use: "Cards and fields" },
  { token: "canvas", hex: "#fbfbfc", className: "bg-canvas", use: "The page" },
  { token: "sunken", hex: "#f4f5f7", className: "bg-sunken", use: "Wells, recessed areas" },
  { token: "g-50", hex: "#f8f9fa", className: "bg-g-50", use: "The sidebar, hovered rows" },
  { token: "g-100", hex: "#eef0f3", className: "bg-g-100", use: "Hairlines inside cards" },
  { token: "g-200", hex: "#dee1e7", className: "bg-g-200" },
  { token: "g-300", hex: "#b1b7c3", className: "bg-g-300" },
  { token: "g-400", hex: "#8a909c", className: "bg-g-400", use: "Placeholders, quiet icons" },
  { token: "g-500", hex: "#676e7b", className: "bg-g-500", use: "Lines under a title" },
  { token: "g-600", hex: "#5b616e", className: "bg-g-600", use: "Body copy" },
  { token: "g-700", hex: "#444852", className: "bg-g-700", use: "Labels" },
  { token: "g-800", hex: "#32353d", className: "bg-g-800" },
  { token: "ink", hex: "#0a0b0d", className: "bg-ink", use: "Titles and values" }
]

export interface Meaning {
  readonly name: string
  readonly use: string
  readonly text: string
  readonly swatches: ReadonlyArray<Swatch>
}

export const MEANINGS: ReadonlyArray<Meaning> = [
  {
    name: "Gain",
    use: "Up moves, filled, within its limits",
    text: "text-gain",
    swatches: [
      { token: "gain", hex: "#0b8043", className: "bg-gain" },
      { token: "gain-wash", hex: "#effaf3", className: "bg-gain-wash" },
      { token: "gain-line", hex: "#c9ecd7", className: "bg-gain-line" }
    ]
  },
  {
    name: "Loss",
    use: "Down moves, blocked, didn't go through, deleting",
    text: "text-loss",
    swatches: [
      { token: "loss", hex: "#cc3519", className: "bg-loss" },
      { token: "loss-wash", hex: "#fff3ef", className: "bg-loss-wash" },
      { token: "loss-line", hex: "#ffd3c7", className: "bg-loss-line" }
    ]
  },
  {
    name: "Warn",
    use: "Near a limit, waiting, needs attention",
    text: "text-warn",
    swatches: [
      { token: "warn", hex: "#8a5f00", className: "bg-warn" },
      { token: "warn-wash", hex: "#fff8e1", className: "bg-warn-wash" },
      { token: "warn-line", hex: "#f3e2a6", className: "bg-warn-line" }
    ]
  },
  {
    name: "Info",
    use: "On its way, needs your approval, a note",
    text: "text-info",
    swatches: [
      { token: "info", hex: "#2a5bff", className: "bg-info" },
      { token: "info-wash", hex: "#f3f5ff", className: "bg-info-wash" },
      { token: "info-line", hex: "#d4dbff", className: "bg-info-line" }
    ]
  }
]

export const SERIES: ReadonlyArray<Swatch> = [
  { token: "series-1", hex: "#2a5bff", className: "bg-series-1" },
  { token: "series-2", hex: "#3c8aff", className: "bg-series-2" },
  { token: "series-3", hex: "#66c800", className: "bg-series-3" },
  { token: "series-4", hex: "#ffd12f", className: "bg-series-4" },
  { token: "series-5", hex: "#fea8cd", className: "bg-series-5" },
  { token: "series-6", hex: "#cd99fd", className: "bg-series-6" },
  { token: "series-7", hex: "#b8a581", className: "bg-series-7" },
  { token: "series-8", hex: "#444852", className: "bg-series-8" },
  { token: "series-cash", hex: "#b1b7c3", className: "bg-series-cash", use: "Cash, always last" }
]
