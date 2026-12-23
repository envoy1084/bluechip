// The export buttons every asset in the kit carries: Copy puts a PNG on the clipboard, Download offers each format
// the asset has. What an asset is drawn with decides its formats: an SVG exports as SVG and as PNG at any scale, a
// canvas as the PNG it holds and, when it moves, as a video, a piece of the page as PNG.
import { Button } from "@bluechip/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@bluechip/ui/components/dropdown-menu"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { type RefObject, useEffect, useRef, useState } from "react"
import { copyPng, download, pngOfCanvas, pngOfElement, pngOfSvg, svgOf } from "./files.ts"
import { recordCanvas, videoFormat } from "./record.ts"

/** What the asset is drawn with. */
export type ExportSource = "svg" | "canvas" | "page"

export interface ExportActionsProps {
  /** Names the files: `name.svg`, `name@2x.png`, `name.mp4`. */
  readonly name: string
  readonly source: ExportSource
  /**
   * The element holding the asset: its SVG or canvas, or the piece of the page (its `data-capture` element when it
   * holds one, so a frame around a social image stays out of it).
   */
  readonly target: RefObject<HTMLElement | null>
  /** The PNG scales offered for an SVG or a piece of the page. */
  readonly scales?: ReadonlyArray<number>
  /** A canvas that moves records this long; `replay` starts it from the top as the recording begins. */
  readonly motion?: { readonly seconds: number; readonly replay?: () => void }
  /** The ground a video is recorded on, since the art is drawn on transparent canvases. */
  readonly background?: string
  /** Icons alone, for a small tile. */
  readonly compact?: boolean
  readonly className?: string
}

const DEFAULT_SCALES: Record<ExportSource, ReadonlyArray<number>> = { svg: [1, 2, 4], canvas: [1, 2, 4], page: [1, 2] }

const fileOf = (name: string, scale: number) => `${name}${scale === 1 ? "" : `@${scale}x`}.png`

export function ExportActions(
  { name, source, target, scales = DEFAULT_SCALES[source], motion, background = "#ffffff", compact = false, className }:
    ExportActionsProps
) {
  const [said, setSaid] = useState<{ readonly words: string; readonly ok: boolean } | undefined>(undefined)
  const [recording, setRecording] = useState(false)
  const clear = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(clear.current), [])

  const tell = (words: string, ok = true) => {
    clearTimeout(clear.current)
    setSaid({ words, ok })
    clear.current = setTimeout(() => setSaid(undefined), 1600)
  }
  const failed = (words: string) => () => tell(words, false)

  const holder = () => target.current
  const canvas = () => holder()?.querySelector("canvas") ?? undefined
  const svg = () => {
    const element = holder()
    return element === null ? undefined : svgOf(element)
  }

  // Each source's PNG; undefined when the asset isn't drawn yet.
  const png = (scale: number): Promise<Blob> | undefined => {
    const element = holder()
    if (element === null) return undefined
    if (source === "page") return pngOfElement(element.querySelector<HTMLElement>("[data-capture]") ?? element, scale)
    if (source === "canvas") {
      const drawn = canvas()
      return drawn === undefined ? undefined : pngOfCanvas(drawn, scale)
    }
    return svgOf(element)?.then((text) => pngOfSvg(text, scale))
  }

  const copy = () => {
    const image = png(source === "page" ? 1 : 2)
    if (image === undefined) return tell("Nothing to copy", false)
    copyPng(image).then(() => tell("PNG copied"), failed("Couldn't copy"))
  }

  const savePng = (scale: number) => {
    png(scale)?.then((blob) => download(blob, fileOf(name, scale)), failed("Couldn't make the PNG"))
  }

  const saveSvg = () => {
    svg()?.then(
      (text) => download(new Blob([text], { type: "image/svg+xml" }), `${name}.svg`),
      failed("Couldn't make the SVG")
    )
  }

  // Safari only lets a write started in the click itself through, so the text goes as a promised blob.
  const copySvg = () => {
    const text = svg()
    if (text === undefined) return
    const blob = text.then((value) => new Blob([value], { type: "text/plain" }))
    navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]).then(
      () => tell("SVG copied"),
      failed("Couldn't copy")
    )
  }

  const format = motion === undefined ? undefined : videoFormat()
  const record = () => {
    const drawn = canvas()
    if (drawn === undefined || motion === undefined) return
    setRecording(true)
    motion.replay?.()
    // A replay remounts the canvas, so the recording reads the new one a frame later.
    requestAnimationFrame(() => {
      recordCanvas(canvas() ?? drawn, { seconds: motion.seconds, background })
        .then(({ blob, extension }) => {
          download(blob, `${name}.${extension}`)
          tell("Video saved")
        }, failed("Couldn't record"))
        .finally(() => setRecording(false))
    })
  }

  return (
    <span className={cn("flex shrink-0 items-center gap-0.5", className)}>
      <span
        aria-live="polite"
        className={cn(
          "mr-1 text-caption",
          said?.ok === false ? "text-loss" : "text-g-600",
          (said === undefined || compact) && "sr-only"
        )}
      >
        {said?.words}
      </span>
      <Button size={compact ? "icon-sm" : "xs"} variant="ghost" onClick={copy} aria-label={`Copy ${name} as PNG`}>
        <Icon name={said?.ok === true ? "check" : "copy"} size={14} />
        {compact ? null : "Copy"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={recording}
          render={<Button size={compact ? "icon-sm" : "xs"} variant="ghost" aria-label={`Download ${name}`} />}
        >
          {recording ?
            (
              <>
                <Icon name="stop" size={14} className="text-loss" />
                {compact ? null : `Recording ${motion?.seconds} s`}
              </>
            ) :
            (
              <>
                <Icon name="download" size={14} />
                {compact ? null : "Download"}
              </>
            )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {source === "svg" ?
            (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Vector</DropdownMenuLabel>
                  <DropdownMenuItem onClick={saveSvg}>
                    <Icon name="download" size={16} />SVG
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={copySvg}>
                    <Icon name="copy" size={16} />Copy SVG code
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            ) :
            null}
          <DropdownMenuGroup>
            <DropdownMenuLabel>Image</DropdownMenuLabel>
            {scales.map((scale) => (
              <DropdownMenuItem key={scale} onClick={() => savePng(scale)}>
                <Icon name="image" size={16} />PNG {scale}x{motion === undefined ? "" : ", this frame"}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          {motion === undefined ? null : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Video</DropdownMenuLabel>
                <DropdownMenuItem disabled={format === undefined} onClick={record}>
                  <Icon name="play" size={16} />
                  {format === undefined ?
                    "This browser can't record" :
                    `${format.extension.toUpperCase()}, ${motion.seconds} seconds`}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
