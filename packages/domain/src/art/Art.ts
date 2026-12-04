/**
 * The art a name gets, as images the server serves and ENS points to: its butterfly on a raised tile (an avatar) and a
 * still of the dot grid tinted with the butterfly's colours (a header). Both are drawn from the same seed as the app's
 * butterflies, so a name looks the same in the app, in wallets and on ENS.
 *
 * @since 0.0.0
 */
import { BUTTERFLY_COLORS, BUTTERFLY_HEIGHT, BUTTERFLY_WIDTH, butterflyPixels, hash } from "./Butterfly.ts"

/**
 * The avatar's size in pixels, square.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const AVATAR_SIZE = 512

/**
 * The header's size in pixels, as ENS apps show headers (3:1).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const HEADER_SIZE = { width: 1500, height: 500 } as const

// mulberry32, as the app's motion uses, so a seed gives the same numbers everywhere.
const seededRandom = (seed: number): () => number => {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let x = Math.imul(state ^ (state >>> 15), 1 | state)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

// The dot grid's smooth value noise with three octaves (the app's `dotGrid`), seeded.
const valueNoise = (seed: number): (x: number, y: number) => number => {
  const r = seededRandom(seed)
  const values = Float32Array.from({ length: 256 }, r)
  const perm = Uint8Array.from({ length: 512 }, (_, i) => i & 255)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    const swap = perm[i] ?? 0
    perm[i] = perm[j] ?? 0
    perm[j] = swap
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i] ?? 0
  const at = (x: number, y: number): number => values[perm[(x & 255) + (perm[y & 255] ?? 0)] ?? 0] ?? 0
  const one = (x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf)
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w
  }
  return (x, y) => one(x, y) * 0.57 + one(x * 2.03, y * 2.03) * 0.29 + one(x * 4.1, y * 4.1) * 0.14
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value))

const round = (value: number): number => Math.round(value * 100) / 100

/**
 * One square of a header: its centre, its side (0 to 1 of a full cell) and its colour.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface HeaderCell {
  readonly x: number
  readonly y: number
  readonly size: number
  readonly color: string
}

const CELL = 30
const GAP = 8
const THRESHOLD = 0.3
const GREY = "#b2b8c4"

/**
 * The header's squares for a seed: the dot grid's noise at rest (its still frame), faded toward the edges, the
 * fullest tinted with the butterfly's main and accent colours.
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export const headerCells = (seed: string): ReadonlyArray<HeaderCell> => {
  const h = hash(seed)
  const [main, accent] = BUTTERFLY_COLORS[h % BUTTERFLY_COLORS.length]!
  const noise = valueNoise(h)
  const { height, width } = HEADER_SIZE
  const cols = Math.floor(width / CELL), rows = Math.floor(height / CELL)
  const ox = (width - cols * CELL) / 2 + CELL / 2, oy = (height - rows * CELL) / 2 + CELL / 2

  const raw: Array<{ readonly x: number; readonly y: number; readonly v: number }> = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = ox + i * CELL, y = oy + j * CELL
      const dx = (x / width - 0.5) * 2, dy = (y / height - 0.5) * 2
      const vignette = clamp(1.35 - Math.hypot(dx * 0.6, dy) * 0.55)
      raw.push({ x, y, v: clamp((noise(i * 0.11, j * 0.11) - THRESHOLD) / (1 - THRESHOLD)) * vignette })
    }
  }

  // Scaled to the seed's strongest square, so every header fills out: the fullest squares take the butterfly's
  // colours, the rest stay grey, and the faintest are left out.
  const strongest = Math.max(...raw.map((cell) => cell.v), 0.0001)
  const cells: Array<HeaderCell> = []
  for (const cell of raw) {
    const v = cell.v / strongest
    if (v < 0.12) continue
    const color = v > 0.78 ? main : v > 0.6 ? accent : GREY
    cells.push({ x: round(cell.x), y: round(cell.y), size: round(0.3 + 0.7 * v), color })
  }
  return cells
}

/**
 * The avatar for a seed as SVG: its butterfly, pixel for pixel, on the app's raised white tile.
 *
 * **Example** (An avatar)
 *
 * ```ts import.meta.vitest
 * import { avatarSvg } from "@bluechip/domain/art/Art"
 *
 * avatarSvg("alice.bchip.eth").startsWith("<svg") // => true
 * ```
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export const avatarSvg = (seed: string): string => {
  const size = AVATAR_SIZE
  const unit = 40
  const left = (size - BUTTERFLY_WIDTH * unit) / 2, top = (size - BUTTERFLY_HEIGHT * unit) / 2
  const pixels = butterflyPixels(seed).map((pixel) =>
    `<rect x="${left + pixel.x * unit}" y="${top + pixel.y * unit}" width="${unit}" height="${unit}" ` +
    `fill="${pixel.color}"/>`
  ).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<defs><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/>` +
    `<stop offset="1" stop-color="#eef1f6"/></linearGradient></defs>` +
    `<rect width="${size}" height="${size}" fill="url(#tile)"/>` +
    `<g shape-rendering="crispEdges">${pixels}</g></svg>`
}

/**
 * The header for a seed as SVG: the dot grid's still frame in the butterfly's colours.
 *
 * **Example** (A header)
 *
 * ```ts import.meta.vitest
 * import { headerSvg } from "@bluechip/domain/art/Art"
 *
 * headerSvg("alice.bchip.eth").includes('width="1500"') // => true
 * ```
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export const headerSvg = (seed: string): string => {
  const { height, width } = HEADER_SIZE
  const full = CELL - GAP
  const squares = headerCells(seed).map((cell) => {
    const side = round(full * cell.size)
    return `<rect x="${round(cell.x - side / 2)}" y="${round(cell.y - side / 2)}" width="${side}" height="${side}" ` +
      `rx="${round(side * 0.28)}" fill="${cell.color}"/>`
  }).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}"><defs><linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef1f6"/></linearGradient></defs>` +
    `<rect width="${width}" height="${height}" fill="url(#ground)"/>${squares}</svg>`
}

/**
 * An account's art seed: its address, which never changes and is already public.
 *
 * @stability unstable
 * @category seeds
 * @since 0.0.0
 */
export const accountArtSeed = (account: string): string => account.toLowerCase()

/**
 * An agent's art seed: its account's address and its lane, both public and fixed for the agent's life (its name moves
 * with its account's handle, and its session key changes at each renewal).
 *
 * **Example** (A seed)
 *
 * ```ts import.meta.vitest
 * import { agentArtSeed } from "@bluechip/domain/art/Art"
 *
 * agentArtSeed("0x00000000000000000000000000000000000000AA", 3) // => "0x00000000000000000000000000000000000000aa-3"
 * ```
 *
 * @stability unstable
 * @category seeds
 * @since 0.0.0
 */
export const agentArtSeed = (account: string, lane: number): string => `${account.toLowerCase()}-${lane}`

/**
 * Whether a string is an art seed: an address, with an agent's lane or without.
 *
 * @stability unstable
 * @category seeds
 * @since 0.0.0
 */
export const isArtSeed = (seed: string): boolean => /^0x[0-9a-f]{40}(-\d{1,9})?$/.test(seed)

/**
 * The words on a shared link's card: the name's first label in bold and the rest after it (`alice` and `.bchip.eth`,
 * `momentum` and `.alice.bchip.eth`), and one line under it.
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export interface ShareCardText {
  readonly label: string
  readonly parent: string
  readonly line: string
}

const escapeXml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const cut = (text: string, most: number): string => text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`

/**
 * The card a shared link shows (1200 by 630, as link previews take), drawn in Inter: the header behind, fading to
 * white behind the words so they always read; its butterfly on a white tile; the name, large, its first label in ink
 * and the rest in grey, smaller as it grows longer; a line under it; and bluechip's lockup along the bottom.
 *
 * **Example** (A card)
 *
 * ```ts import.meta.vitest
 * import { shareCardSvg } from "@bluechip/domain/art/Art"
 *
 * const card = shareCardSvg("0x5e1f0000000000000000000000000000000b1c4f", {
 *   label: "alice",
 *   parent: ".bchip.eth",
 *   line: "Long-term, mostly chips."
 * })
 * card.includes(">alice<") // => true
 * ```
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export const shareCardSvg = (seed: string, text: ShareCardText): string => {
  const width = 1200, height = 630, tile = 168, left = 80
  const fit = (svg: string, attributes: string) =>
    svg.replace(/ width="\d+" height="\d+"/, "").replace("<svg ", `<svg ${attributes} `)

  // Its own ids, so they never meet the header's and the butterfly's inside it. The name shrinks to stay on one line (Inter's bold runs about 0.6 of its size a character), never under 40.
  const label = cut(text.label, 28)
  const parent = cut(text.parent, 40 - Math.min(label.length, 20))
  const nameSize = Math.max(40, Math.min(76, Math.floor((width - left * 2) / (0.6 * (label.length + parent.length)))))

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="card-fade" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#ffffff" stop-opacity="0.97"/><stop offset="0.62" stop-color="#ffffff" stop-opacity="0.93"/>` +
    `<stop offset="1" stop-color="#ffffff" stop-opacity="0.35"/></linearGradient>` +
    `<clipPath id="card-tile"><rect x="${left}" y="88" width="${tile}" height="${tile}" rx="40"/></clipPath>` +
    `<mask id="card-mark" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">` +
    `<circle cx="32" cy="32" r="30" fill="#fff"/><polyline points="-2,48 22,32 32,40 66,12" fill="none" stroke="#000" ` +
    `stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></mask></defs>` +
    fit(headerSvg(seed), `x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"`) +
    `<rect width="${width}" height="${height}" fill="url(#card-fade)"/>` +
    `<rect x="${left - 6}" y="82" width="${tile + 12}" height="${tile + 12}" rx="46" fill="#ffffff"/>` +
    `<g clip-path="url(#card-tile)">${
      fit(avatarSvg(seed), `x="${left}" y="88" width="${tile}" height="${tile}"`)
    }</g>` +
    `<text x="${left}" y="${340 + Math.round(nameSize * 0.35)}" font-family="Inter" font-size="${nameSize}" ` +
    `letter-spacing="-${(nameSize * 0.03).toFixed(1)}">` +
    `<tspan font-weight="700" fill="#0a0b0d">${escapeXml(label)}</tspan>` +
    `<tspan font-weight="500" fill="#8a909c">${escapeXml(parent)}</tspan></text>` +
    `<text x="${left}" y="${410 + Math.round(nameSize * 0.35)}" font-family="Inter" font-weight="500" font-size="30" ` +
    `fill="#4a4f5a">${escapeXml(cut(text.line, 62))}</text>` +
    `<g transform="translate(${left} 522)"><svg width="40" height="40" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" fill="#2a5bff" mask="url(#card-mark)"/></svg></g>` +
    `<text x="${left + 52}" y="553" font-family="Inter" font-weight="700" font-size="33" letter-spacing="-1.4" ` +
    `fill="#0a0b0d">bluechip</text></svg>`
}
