// What the kit's assets export as, made in the browser from what's on the page: an SVG as it's drawn, a canvas's
// pixels, or a piece of the page (the social images) drawn by modern-screenshot.
import { domToBlob } from "modern-screenshot"

/** Hands a file to the browser's downloads. */
export const download = (blob: Blob, file: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = file
  link.click()
  // Safari starts the download after the click returns, so the URL has to outlive it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("The font didn't read"))
    reader.readAsDataURL(blob)
  })

// The page's Latin @font-face rules for a family: the wordmark needs no other script.
const fontFacesOf = (family: string) =>
  Array.from(document.styleSheets).flatMap((sheet) => {
    try {
      return Array.from(sheet.cssRules).filter((rule): rule is CSSFontFaceRule =>
        rule instanceof CSSFontFaceRule && rule.style.getPropertyValue("font-family").includes(family)
      )
    } catch {
      return [] // a sheet from another origin can't be read, and holds none of ours
    }
  }).filter((rule) => /U\+0+-0*FF\b/i.test(rule.style.getPropertyValue("unicode-range")))

/**
 * Inter, embedded in an SVG that sets text, as a data URL: an SVG on its own (a file, or drawn as an image) can't
 * load the page's fonts, so the wordmark would fall back to a system font.
 */
const withFonts = async (svg: string) => {
  if (!svg.includes("<text")) return svg
  const faces = await Promise.all(
    fontFacesOf("Inter Variable").map(async (rule) => {
      const url = /url\("?([^")]+)"?\)/.exec(rule.style.getPropertyValue("src"))?.[1]
      if (url === undefined) return ""
      const font = await dataUrlOf(
        await (await fetch(new URL(url, rule.parentStyleSheet?.href ?? location.href))).blob()
      )
      return `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(${font}) format("woff2")}`
    })
  )
  return svg.replace(/^(<svg[^>]*>)/, `$1<style>${faces.join("")}</style>`)
}

/**
 * The first SVG in `holder`, standing alone: its computed colour written in (`currentColor` resolves where it's
 * drawn) and Inter embedded when it sets text.
 */
export const svgOf = (holder: HTMLElement): Promise<string> | undefined => {
  const svg = holder.querySelector("svg")
  if (svg === null) return undefined
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  const color = getComputedStyle(svg).color
  copy.setAttribute("style", `color:${color}`)
  if (!copy.getAttribute("width") || !copy.getAttribute("height")) {
    const box = svg.getBoundingClientRect()
    copy.setAttribute("width", String(Math.round(box.width)))
    copy.setAttribute("height", String(Math.round(box.height)))
  }
  return withFonts(copy.outerHTML.replaceAll("currentColor", color))
}

const blobOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob === null ? reject(new Error("The canvas gave no image")) : resolve(blob)),
      "image/png"
    )
  )

/** An SVG drawn at `scale` times its size, as a PNG. */
export const pngOfSvg = (svg: string, scale: number) =>
  new Promise<Blob>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(image.width * scale)
      canvas.height = Math.round(image.height * scale)
      const context = canvas.getContext("2d")
      if (context === null) return reject(new Error("No canvas"))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      blobOf(canvas).then(resolve, reject)
    }
    image.onerror = () => reject(new Error("The SVG didn't draw"))
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

/**
 * A canvas's pixels as they are now, transparency kept, `scale` times its backing size. The art is pixels and line
 * halftone, so it scales by whole numbers with no smoothing and stays crisp.
 */
export const pngOfCanvas = (canvas: HTMLCanvasElement, scale: number) => {
  if (scale === 1) return blobOf(canvas)
  const larger = document.createElement("canvas")
  larger.width = canvas.width * scale
  larger.height = canvas.height * scale
  const context = larger.getContext("2d")
  if (context === null) return Promise.reject(new Error("No canvas"))
  context.imageSmoothingEnabled = false
  context.drawImage(canvas, 0, 0, larger.width, larger.height)
  return blobOf(larger)
}

/** A piece of the page at `scale` times its CSS size, with the page's fonts embedded. */
export const pngOfElement = (element: HTMLElement, scale: number) => domToBlob(element, { scale, type: "image/png" })

/**
 * Puts a PNG on the clipboard. It takes the promise rather than the image: Safari only allows a write started in
 * the click itself, so the image is made while the clipboard waits.
 */
export const copyPng = (png: Promise<Blob>) => navigator.clipboard.write([new ClipboardItem({ "image/png": png })])
