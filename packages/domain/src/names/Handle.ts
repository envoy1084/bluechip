/**
 * The handle of a name under `bchip.eth` (the `alice` of `alice.bchip.eth`): the rules it keeps beyond ENSIP-15's, the
 * handles reserved against impersonation, and handles suggested from a display name. Normalising a handle (ENSIP-15)
 * is the chain package's, through viem; these take the normalised label.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AFFIXES } from "./reserved/Affixes.ts"
import { COMPANIES } from "./reserved/Companies.ts"
import { PEOPLE } from "./reserved/People.ts"
import { PLATFORM } from "./reserved/Platform.ts"
import { ROLE_WORDS } from "./reserved/RoleWords.ts"
import { TICKERS } from "./reserved/Tickers.ts"
import { WEB3 } from "./reserved/Web3.ts"

/**
 * The fewest characters a handle has (as people see them: an emoji is one).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const HANDLE_MIN = 3

/**
 * The most characters a handle has: one DNS label's 63, as Namespace allows. Screens shorten a long name and show it
 * whole on hover.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const HANDLE_MAX = 63

/**
 * Why a handle can't be had: not a valid ENS name (ENSIP-15), too short or long, more than one label, or reserved.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const HandleProblem = Schema.Literals(["invalid", "tooShort", "tooLong", "dots", "reserved"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type HandleProblem = typeof HandleProblem.Type

const RESERVED: ReadonlySet<string> = new Set([...TICKERS, ...COMPANIES, ...WEB3, ...PEOPLE, ...PLATFORM])

// Below this, a brand with an affix is too likely an ordinary word (`app` + a ticker).
const MIN_BRAND_WITH_AFFIX = 4

const graphemes = (label: string): number => [...new Intl.Segmenter().segment(label)].length

/**
 * Whether a normalised handle passes as a reserved one: itself, without its hyphens, underscores or digits
 * (`uni-swap`, `uniswap2`), a brand with an affix (`uniswaphq`, `getcoinbase`), or anything with a staff word in it
 * (`coinbase-support`, `officialteam`).
 *
 * **Example** (Reserved)
 *
 * ```ts import.meta.vitest
 * import { isReserved } from "@bluechip/domain/names/Handle"
 *
 * assert.isTrue(isReserved("uni-swap"))
 * assert.isFalse(isReserved("alice"))
 * ```
 *
 * @stability unstable
 * @category reserved
 * @since 0.0.0
 */
export const isReserved = (label: string): boolean => {
  const skeleton = label.replace(/[-_]/g, "")
  const letters = skeleton.replace(/[0-9]/g, "")
  if (RESERVED.has(label) || RESERVED.has(skeleton)) return true
  if (letters.length >= HANDLE_MIN && RESERVED.has(letters)) return true
  if (ROLE_WORDS.some((word) => letters.includes(word))) return true

  return AFFIXES.some((affix) => {
    const before = letters.startsWith(affix) ? letters.slice(affix.length) : ""
    const after = letters.endsWith(affix) ? letters.slice(0, -affix.length) : ""
    return (before.length >= MIN_BRAND_WITH_AFFIX && RESERVED.has(before)) ||
      (after.length >= MIN_BRAND_WITH_AFFIX && RESERVED.has(after))
  })
}

/**
 * What's wrong with a handle ENSIP-15 already normalised, or `null` when it can be had (if no one has it).
 *
 * **Example** (Problems)
 *
 * ```ts import.meta.vitest
 * import { handleProblem } from "@bluechip/domain/names/Handle"
 *
 * assert.strictEqual(handleProblem("al"), "tooShort")
 * assert.strictEqual(handleProblem("alice"), null)
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.0
 */
export const handleProblem = (label: string): HandleProblem | null => {
  if (label.includes(".")) return "dots"
  const length = graphemes(label)
  if (length < HANDLE_MIN) return "tooShort"
  if (length > HANDLE_MAX) return "tooLong"
  if (isReserved(label)) return "reserved"
  return null
}

/**
 * Handles to offer from a display name, best first, each keeping the rules (not checked for being taken):
 * "Vedant C" gives `vedant`, `vedantc`, `vedant-c`, then the first with a number.
 *
 * **Example** (Suggestions)
 *
 * ```ts import.meta.vitest
 * import { suggestHandles } from "@bluechip/domain/names/Handle"
 *
 * assert.deepStrictEqual(suggestHandles("Vedant C", 4), ["vedant", "vedantc", "vedant-c", "vedant1"])
 * ```
 *
 * @stability unstable
 * @category suggestions
 * @since 0.0.0
 */
export const suggestHandles = (displayName: string | null, count: number): ReadonlyArray<string> => {
  const words = (displayName ?? "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ")
    .filter((word) => word !== "")
  if (words.length === 0) return []

  const first = words[0]!
  const bases = [first, words.join(""), words.join("-")]
  const candidates = [...bases, ...[1, 2, 3, 7, 21, 42, 99].map((n) => `${first}${n}`)]
  const kept = new Set(candidates.filter((handle) => handleProblem(handle) === null))
  return [...kept].slice(0, count)
}
