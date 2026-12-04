/**
 * A handle as typed, normalised by ENSIP-15 (viem's `normalize`), then checked against bluechip's own rules.
 *
 * @since 0.0.0
 */
import { type HandleProblem, handleProblem } from "@bluechip/domain/names/Handle"
import { normalize } from "viem/ens"

/**
 * The handle `input` would claim, as ENSIP-15 normalises it (`Alice` is `alice`), and what's wrong with it: `invalid`
 * when ENSIP-15 refuses it, else bluechip's rules (`null` when it can be had, if no one has it).
 *
 * **Example** (Checking a handle)
 *
 * ```ts import.meta.vitest
 * import { checkHandle } from "@bluechip/chain/ens/Handle"
 *
 * assert.deepStrictEqual(checkHandle(" Alice "), { handle: "alice", problem: null })
 * assert.deepStrictEqual(checkHandle("a b"), { handle: "a b", problem: "invalid" })
 * ```
 *
 * @stability unstable
 * @category handles
 * @since 0.0.0
 */
export const checkHandle = (input: string): { readonly handle: string; readonly problem: HandleProblem | null } => {
  const typed = input.trim()
  try {
    const handle = normalize(typed)
    return { handle, problem: handle === "" ? "tooShort" : handleProblem(handle) }
  } catch {
    return { handle: typed, problem: "invalid" }
  }
}

/**
 * Any ENS name as typed, normalised by ENSIP-15 (`Vitalik.ETH` is `vitalik.eth`), or `null` when it isn't one.
 *
 * **Example** (Normalising a name)
 *
 * ```ts import.meta.vitest
 * import { normalizeName } from "@bluechip/chain/ens/Handle"
 *
 * assert.strictEqual(normalizeName(" Vitalik.ETH "), "vitalik.eth")
 * assert.strictEqual(normalizeName("a b.eth"), null)
 * ```
 *
 * @stability unstable
 * @category names
 * @since 0.0.0
 */
export const normalizeName = (input: string): string | null => {
  try {
    const name = normalize(input.trim())
    return name === "" ? null : name
  } catch {
    return null
  }
}
