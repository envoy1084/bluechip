// Copy and download for what's drawn in SVG (the logo, app icons, icons, illustrations): the SVG as text, the SVG as a
// file, and a PNG at 1x and 2x, drawn from the same SVG on a canvas.
import { Button } from "@bluechip/ui/components/button"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useRef, useState } from "react"

// The SVG with its computed colours written in (`currentColor` resolves where it's drawn), ready to stand alone.
const svgOf = (holder: HTMLElement | null): string | undefined => {
  const svg = holder?.querySelector("svg")
  if (svg === null || svg === undefined) return undefined
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  const color = getComputedStyle(svg).color
  copy.setAttribute("style", `color:${color}`)
  if (!copy.getAttribute("width") || !copy.getAttribute("height")) {
    const box = svg.getBoundingClientRect()
    copy.setAttribute("width", String(Math.round(box.width)))
    copy.setAttribute("height", String(Math.round(box.height)))
  }
  return copy.outerHTML.replaceAll("currentColor", color)
}

const download = (href: string, file: string) => {
  const link = document.createElement("a")
  link.href = href
  link.download = file
  link.click()
}

const pngOf = (svg: string, scale: number) =>
  new Promise<string>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = image.width * scale
      canvas.height = image.height * scale
      const context = canvas.getContext("2d")
      if (context === null) return reject(new Error("no canvas"))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL("image/png"))
    }
    image.onerror = () => reject(new Error("the SVG didn't draw"))
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

/** A drawn asset with its copy and download buttons; `name` names the files. */
export function Asset({ name, label, className, children }: {
  readonly name: string
  readonly label?: string | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}) {
  const holder = useRef<HTMLDivElement>(null)
  const [said, setSaid] = useState<string | undefined>(undefined)
  const tell = (words: string) => {
    setSaid(words)
    setTimeout(() => setSaid(undefined), 1200)
  }
  const svg = () => svgOf(holder.current)

  return (
    <figure className={cn("group grid min-w-0 gap-2", className)}>
      <div ref={holder} className="grid min-h-24 place-items-center rounded-lg bg-g-50 p-4">{children}</div>
      <figcaption className="flex flex-wrap items-center justify-between gap-1">
        <span className="min-w-0 truncate text-caption text-g-600">{said ?? label ?? name}</span>
        <span className="flex shrink-0 gap-1">
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              const text = svg()
              if (text !== undefined) void navigator.clipboard.writeText(text).then(() => tell("SVG copied"))
            }}
          >
            Copy SVG
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              const text = svg()
              if (text === undefined) return
              const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }))
              download(url, `${name}.svg`)
              URL.revokeObjectURL(url)
            }}
          >
            SVG
          </Button>
          {[1, 2].map((scale) => (
            <Button
              key={scale}
              size="xs"
              variant="ghost"
              onClick={() => {
                const text = svg()
                if (text !== undefined) {
                  void pngOf(text, scale).then((url) => download(url, `${name}${scale === 1 ? "" : `@${scale}x`}.png`))
                }
              }}
            >
              PNG {scale}x
            </Button>
          ))}
        </span>
      </figcaption>
    </figure>
  )
}
