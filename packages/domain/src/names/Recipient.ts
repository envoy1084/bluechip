/**
 * Sending to a name: which of the addresses an ENS name lists bluechip sends to on Base, and how sure that is.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Address } from "../Ids.ts"
import { NAME_PARENT } from "./Name.ts"

/**
 * Where a name's address came from:
 * - `base`: the name lists one for Base (or it's a bluechip account's, the same address everywhere);
 * - `anyChain`: ENSIP-19's default address, listed for every EVM network;
 * - `ethereumOnly`: only an Ethereum address, which may not receive on Base: the person must say they're sure.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const RecipientSource = Schema.Literals(["base", "anyChain", "ethereumOnly"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RecipientSource = typeof RecipientSource.Type

/**
 * A name resolved for sending: the name as ENSIP-15 normalised it, the address bluechip would send to, where that
 * address came from, and whether it's a bluechip account's (under `bchip.eth`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Recipient extends Schema.Class<Recipient>("@bluechip/domain/names/Recipient/Recipient")({
  name: Schema.String,
  address: Address,
  source: RecipientSource,
  bluechip: Schema.Boolean
}) {}

/**
 * The addresses a name lists that matter for sending on Base, `null` where it lists none.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ListedAddresses {
  readonly base: Address | null
  readonly anyChain: Address | null
  readonly ethereum: Address | null
}

/**
 * Whether `name` is under `bchip.eth`.
 *
 * @stability unstable
 * @category names
 * @since 0.0.0
 */
export const isBluechipName = (name: string): boolean => name.endsWith(`.${NAME_PARENT}`)

/**
 * The full name a person means by what they typed: a bare handle (`bob`) is `bob.bchip.eth`.
 *
 * **Example** (A handle or a name)
 *
 * ```ts import.meta.vitest
 * import { fullNameOf } from "@bluechip/domain/names/Recipient"
 *
 * assert.strictEqual(fullNameOf("bob"), "bob.bchip.eth")
 * assert.strictEqual(fullNameOf("vitalik.eth"), "vitalik.eth")
 * ```
 *
 * @stability unstable
 * @category names
 * @since 0.0.0
 */
export const fullNameOf = (typed: string): string => (typed.includes(".") ? typed : `${typed}.${NAME_PARENT}`)

/**
 * Where to send on Base for `name`, from what it lists: Base's address first; a bluechip account's Ethereum address
 * (the same account everywhere); ENSIP-19's default address; an Ethereum address only, flagged; or `null` when it
 * lists none of them.
 *
 * **Example** (Choosing)
 *
 * ```ts import.meta.vitest
 * import { chooseRecipient } from "@bluechip/domain/names/Recipient"
 *
 * const a = "0x00000000000000000000000000000000000000aa"
 * chooseRecipient("vitalik.eth", { base: null, anyChain: null, ethereum: a })?.source // => "ethereumOnly"
 * ```
 *
 * @stability unstable
 * @category decisions
 * @since 0.0.0
 */
export const chooseRecipient = (name: string, listed: ListedAddresses): Recipient | null => {
  const bluechip = isBluechipName(name)
  const make = (address: Address, source: RecipientSource) => new Recipient({ name, address, source, bluechip })

  if (listed.base !== null) return make(listed.base, "base")
  if (bluechip && listed.ethereum !== null) return make(listed.ethereum, "base")
  if (listed.anyChain !== null) return make(listed.anyChain, "anyChain")
  if (listed.ethereum !== null) return make(listed.ethereum, "ethereumOnly")
  return null
}
