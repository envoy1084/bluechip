// The brand page's files, made in the browser when asked for: the mark as SVG, the mark and lockup as PNG at any size.
// Nothing is stored, so they always match the logo the app draws.

/** The brand's colors, as `packages/ui/src/styles/theme.css` names them. */
export const BRAND_BLUE = "#2a5bff"
export const BRAND_INK = "#0a0b0d"

/** The rising chip as standalone SVG: the logo mark `LogoMark` draws, in one color, `size` pixels square. */
export const markSvg = (color: string, size = 512): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">` +
  `<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">` +
  `<circle cx="32" cy="32" r="30" fill="#fff"/>` +
  `<polyline points="-2,48 22,32 32,40 66,12" fill="none" stroke="#000" stroke-width="7" ` +
  `stroke-linejoin="round" stroke-linecap="round"/></mask>` +
  `<rect width="64" height="64" fill="${color}" mask="url(#cut)"/></svg>`

/** Saves a file the page made, under `name`. */
export const saveFile = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  // The download has started from the URL by the next task; it can go then.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const svgImage = (svg: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("The logo didn't draw"))
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

const canvasPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => blob === null ? reject(new Error("The image didn't draw")) : resolve(blob), "image/png")
  )

const canvasOf = (width: number, height: number, background: string | null) => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")!
  if (background !== null) {
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
  }
  return { canvas, context }
}

/** The mark as a PNG `size` pixels square, a fifth of it clear space when it sits on a background. */
export const markPng = async (
  { color, background, size = 1024 }: { color: string; background: string | null; size?: number }
): Promise<Blob> => {
  const { canvas, context } = canvasOf(size, size, background)
  const inset = background === null ? 0 : Math.round(size * 0.2)
  context.drawImage(await svgImage(markSvg(color, size)), inset, inset, size - inset * 2, size - inset * 2)
  return canvasPng(canvas)
}

/**
 * The lockup, the mark and the wordmark "bluechip" as `Logo` sets them (the wordmark at 0.82 of the mark, Inter at 650,
 * tracked in), as a PNG with clear space of half the mark around it.
 */
export const lockupPng = async (
  { mark, word, background, markSize = 240 }: {
    mark: string
    word: string
    background: string | null
    markSize?: number
  }
): Promise<Blob> => {
  const fontSize = markSize * 0.82
  const font = `650 ${fontSize}px "Inter Variable", Inter, sans-serif`
  await document.fonts.load(font, "bluechip")

  const measure = canvasOf(1, 1, null).context
  measure.font = font
  measure.letterSpacing = `${-0.045 * fontSize}px`
  const wordWidth = Math.ceil(measure.measureText("bluechip").width)
  const gap = Math.round(markSize * 0.36)
  const pad = Math.round(markSize * 0.5)

  const { canvas, context } = canvasOf(pad * 2 + markSize + gap + wordWidth, pad * 2 + markSize, background)
  context.drawImage(await svgImage(markSvg(mark, markSize)), pad, pad, markSize, markSize)
  context.font = font
  context.letterSpacing = `${-0.045 * fontSize}px`
  context.fillStyle = word
  context.textBaseline = "middle"
  context.fillText("bluechip", pad + markSize + gap, pad + markSize / 2 + fontSize * 0.04)
  return canvasPng(canvas)
}
