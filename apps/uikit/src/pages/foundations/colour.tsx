import { cn } from "@bluechip/ui/lib/cn"
import { TICKERS } from "@bluechip/ui/lib/tickers"
import { type CSSProperties, useEffect, useState } from "react"
import { KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { BRAND, MEANINGS, NEUTRALS, SERIES, type Swatch } from "./colour/tokens.ts"

// A token's value as the theme defines it, read from its custom property on the page.
const tokenValue = (token: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`).trim()

/** A colour you can press to copy: its hex, or "Copied" for a moment. */
function CopyColour(
  { hex, label, use, className, style }: {
    readonly hex: string
    readonly label: string
    readonly use?: string | undefined
    readonly className?: string | undefined
    readonly style?: CSSProperties | undefined
  }
) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1200)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <li>
      <button
        type="button"
        aria-label={`Copy ${label}, ${hex}`}
        onClick={() => void navigator.clipboard.writeText(hex).then(() => setCopied(true), () => undefined)}
        className="grid h-full w-full cursor-pointer content-start gap-2 rounded-lg bg-white p-2 pb-3 text-left shadow-e1 transition-shadow duration-fast ease-brand hover:shadow-e3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
      >
        <span className={cn("h-14 rounded-md shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]", className)} style={style} />
        <span className="grid gap-0.5 px-1">
          <span className="text-label font-semibold">{label}</span>
          <span className="font-mono text-caption-sm text-g-500 uppercase">{copied ? "Copied" : hex}</span>
          {use === undefined ? null : <span className="text-caption text-g-500">{use}</span>}
        </span>
      </button>
    </li>
  )
}

function TokenSwatch({ swatch }: { readonly swatch: Swatch }) {
  const [hex] = useState(() => tokenValue(swatch.token))
  return <CopyColour hex={hex} label={swatch.token} use={swatch.use} className={swatch.className} />
}

function Swatches({ swatches }: { readonly swatches: ReadonlyArray<Swatch> }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
      {swatches.map((swatch) => <TokenSwatch key={swatch.token} swatch={swatch} />)}
    </ul>
  )
}

export function ColourPage() {
  return (
    <KitPage title="Colour" intro="The theme's colours and every stock's own. Press a swatch to copy it.">
      <KitSection name="Brand" purpose="Base Blue and the brights." source="packages/ui/src/styles/theme.css">
        <Swatches swatches={BRAND} />
        <UsageNote when="Blue says you can press it." />
      </KitSection>

      <KitSection
        name="Neutrals"
        purpose="The canvas, cards and the greys of text."
        source="packages/ui/src/styles/theme.css"
      >
        <Swatches swatches={NEUTRALS} />
        <UsageNote when="Ink for values, g-600 for body." />
      </KitSection>

      <KitSection
        name="Meaning"
        purpose="Gain, loss, warn and info: text, wash, line."
        source="packages/ui/src/styles/theme.css"
      >
        {MEANINGS.map((meaning) => (
          <div key={meaning.name} className="grid gap-2">
            <span className={cn("text-label font-semibold", meaning.text)}>
              {meaning.name} <span className="font-normal text-g-500">{meaning.use}</span>
            </span>
            <Swatches swatches={meaning.swatches} />
          </div>
        ))}
        <UsageNote when="Never colour alone." copy={["A word or a sign goes with every colour of meaning."]} />
      </KitSection>

      <KitSection
        name="Chart series"
        purpose="The order charts colour their parts."
        source="packages/ui/src/styles/theme.css"
      >
        <Swatches swatches={SERIES} />
        <UsageNote when="Cash is grey and last." />
      </KitSection>

      <KitSection name="Tickers" purpose="Every stock in its company's colours." source="@bluechip/ui/lib/tickers">
        {TICKERS.map((ticker) => (
          <div key={ticker.symbol} className="grid gap-2">
            <span className="text-label font-semibold">
              {ticker.name} <span className="font-normal text-g-500">{ticker.symbol}</span>
            </span>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
              <CopyColour
                hex={ticker.colors.top}
                label="Top"
                style={{ background: ticker.colors.top }}
              />
              <CopyColour
                hex={ticker.colors.bottom}
                label="Bottom, and charts"
                style={{ background: ticker.colors.bottom }}
              />
              <CopyColour hex={ticker.colors.text} label="Text" style={{ background: ticker.colors.text }} />
            </ul>
          </div>
        ))}
        <UsageNote
          when="A stock's chip and its slice."
          props={[["tickerColors(symbol)", "Its top, bottom and text; any other symbol is Base Blue."]]}
        />
      </KitSection>
    </KitPage>
  )
}
