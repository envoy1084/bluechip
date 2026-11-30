// The colour tokens of `packages/ui/src/styles/theme.css`, by name, with the utility that paints each one spelled out
// so Tailwind emits it. Each swatch reads its value from the theme's custom property where it's drawn.

export interface Swatch {
  readonly token: string
  readonly className: string
  readonly use?: string
}

export const BRAND: ReadonlyArray<Swatch> = [
  { token: "blue", className: "bg-blue", use: "Primary actions, links, the logo" },
  { token: "blue-hi", className: "bg-blue-hi", use: "Top of the primary gradient" },
  { token: "blue-lo", className: "bg-blue-lo" },
  { token: "blue-deep", className: "bg-blue-deep", use: "The app icon's shadow" },
  { token: "blue-200", className: "bg-blue-200" },
  { token: "blue-100", className: "bg-blue-100" },
  { token: "blue-50", className: "bg-blue-50", use: "Picked rows, tinted tiles" },
  { token: "cerulean", className: "bg-cerulean" },
  { token: "yellow", className: "bg-yellow" },
  { token: "yellow-soft", className: "bg-yellow-soft" },
  { token: "green", className: "bg-green" },
  { token: "lime", className: "bg-lime" },
  { token: "red", className: "bg-red" },
  { token: "pink", className: "bg-pink" },
  { token: "tan", className: "bg-tan" },
  { token: "lilac", className: "bg-lilac" }
]

export const NEUTRALS: ReadonlyArray<Swatch> = [
  { token: "white", className: "bg-white", use: "Cards and fields" },
  { token: "canvas", className: "bg-canvas", use: "The page" },
  { token: "sunken", className: "bg-sunken", use: "Wells, recessed areas" },
  { token: "g-50", className: "bg-g-50", use: "The sidebar, hovered rows" },
  { token: "g-100", className: "bg-g-100", use: "Hairlines inside cards" },
  { token: "g-200", className: "bg-g-200" },
  { token: "g-300", className: "bg-g-300" },
  { token: "g-400", className: "bg-g-400", use: "Placeholders, quiet icons" },
  { token: "g-500", className: "bg-g-500", use: "Lines under a title" },
  { token: "g-600", className: "bg-g-600", use: "Body copy" },
  { token: "g-700", className: "bg-g-700", use: "Labels" },
  { token: "g-800", className: "bg-g-800" },
  { token: "ink", className: "bg-ink", use: "Titles and values" }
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
      { token: "gain", className: "bg-gain" },
      { token: "gain-wash", className: "bg-gain-wash" },
      { token: "gain-line", className: "bg-gain-line" }
    ]
  },
  {
    name: "Loss",
    use: "Down moves, blocked, didn't go through, deleting",
    text: "text-loss",
    swatches: [
      { token: "loss", className: "bg-loss" },
      { token: "loss-wash", className: "bg-loss-wash" },
      { token: "loss-line", className: "bg-loss-line" }
    ]
  },
  {
    name: "Warn",
    use: "Near a limit, waiting, needs attention",
    text: "text-warn",
    swatches: [
      { token: "warn", className: "bg-warn" },
      { token: "warn-wash", className: "bg-warn-wash" },
      { token: "warn-line", className: "bg-warn-line" }
    ]
  },
  {
    name: "Info",
    use: "On its way, needs your approval, a note",
    text: "text-info",
    swatches: [
      { token: "info", className: "bg-info" },
      { token: "info-wash", className: "bg-info-wash" },
      { token: "info-line", className: "bg-info-line" }
    ]
  }
]

export const SERIES: ReadonlyArray<Swatch> = [
  { token: "series-1", className: "bg-series-1" },
  { token: "series-2", className: "bg-series-2" },
  { token: "series-3", className: "bg-series-3" },
  { token: "series-4", className: "bg-series-4" },
  { token: "series-5", className: "bg-series-5" },
  { token: "series-6", className: "bg-series-6" },
  { token: "series-7", className: "bg-series-7" },
  { token: "series-8", className: "bg-series-8" },
  { token: "series-cash", className: "bg-series-cash", use: "Cash, always last" }
]
