/**
 * Butterflies: a mirrored pixel butterfly from a seed (an agent's or account's name, or an agent's id before it has
 * one), ported exactly from the kit (core.js), so the same seed hatches the same butterfly in the kit, the app, on
 * every device and in the images the server draws for ENS.
 *
 * @since 0.0.0
 */

/**
 * One cell of a butterfly: its column, row and colour.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ButterflyPixel {
  readonly x: number
  readonly y: number
  readonly color: string
}

/**
 * The grid a butterfly is drawn on: 9 columns.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BUTTERFLY_WIDTH = 9

/**
 * The grid a butterfly is drawn on: 7 rows.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BUTTERFLY_HEIGHT = 7

const INK = "#0a0b0d"
// The left half of the wings; the right half mirrors it around the body in column 4.
const MASK = ["0110", "1111", "1111", "0111", "0111", "0110", "0010"]
/**
 * Main and accent colour pairs, picked by the seed's hash.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BUTTERFLY_COLORS: ReadonlyArray<readonly [main: string, accent: string]> = [
  ["#2a5bff", "#3c8aff"],
  ["#fea8cd", "#cd99fd"],
  ["#66c800", "#b6f569"],
  ["#ffd12f", "#f5a300"],
  ["#3c8aff", "#fea8cd"],
  ["#cd99fd", "#2a5bff"]
]

/**
 * 32-bit FNV-1a over the seed's code points (the first UTF-16 unit of each, as the kit does).
 *
 * @stability unstable
 * @category hashing
 * @since 0.0.0
 */
export const hash = (id: string): number => {
  let h = 2166136261
  for (const ch of id) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * The butterfly's pixels for a seed, wings first (each pixel then its mirror), then the body and antennae.
 *
 * **Example** (The same seed, the same butterfly)
 *
 * ```ts import.meta.vitest
 * import { butterflyPixels } from "@bluechip/domain/art/Butterfly"
 *
 * assert.deepStrictEqual(butterflyPixels("momentum.alice.bchip.eth"), butterflyPixels("momentum.alice.bchip.eth"))
 * ```
 *
 * @stability unstable
 * @category art
 * @since 0.0.0
 */
export const butterflyPixels = (id: string): ReadonlyArray<ButterflyPixel> => {
  let h = hash(id)
  const [main, accent] = BUTTERFLY_COLORS[h % BUTTERFLY_COLORS.length]
  const pixels: Array<ButterflyPixel> = []
  for (let y = 0; y < BUTTERFLY_HEIGHT; y++) {
    for (let x = 0; x < 4; x++) {
      if (MASK[y][x] !== "1") continue
      h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
      // Drop about a quarter of the wing pixels, never the column next to the body.
      if ((h & 7) < 2 && x !== 3) continue
      const color = (h >>> 8) % 4 === 0 ? accent : main
      pixels.push({ x, y, color }, { x: 8 - x, y, color })
    }
  }
  for (let y = 1; y <= 5; y++) pixels.push({ x: 4, y, color: INK })
  pixels.push({ x: 3, y: 0, color: INK }, { x: 5, y: 0, color: INK })
  return pixels
}
