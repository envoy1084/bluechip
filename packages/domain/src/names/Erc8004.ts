/**
 * ERC-8004 listings and their ENSIP-25 link: the registry's interoperable address (ERC-7930), the text record that
 * verifies an ENS name for a registry entry, the listing's reference kept on the name, and the registration file a
 * listed agent's URI serves.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { SigningRequestId } from "../Ids.ts"
import { CeremonyOptions } from "../WebAuthn.ts"

/**
 * An EVM address on a chain as ERC-7930's interoperable address, hex: version 1, the eip155 namespace, the chain id's
 * shortest big-endian bytes and the 20-byte address.
 *
 * **Example** (ENSIP-25's example: ERC-8004 on Ethereum)
 *
 * ```ts import.meta.vitest
 * import { erc7930Address } from "@bluechip/domain/names/Erc8004"
 *
 * erc7930Address(1, "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432") // => "0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432"
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const erc7930Address = (chainId: number, address: string): string => {
  let chain = chainId.toString(16)
  if (chain.length % 2 === 1) chain = `0${chain}`
  const chainLength = (chain.length / 2).toString(16).padStart(2, "0")
  // Version 1, the eip155 namespace, the chain reference, then a 20-byte (0x14) address.
  return `0x00010000${chainLength}${chain}14${address.slice(2).toLowerCase()}`
}

/**
 * ENSIP-25's text record key verifying an ENS name for an agent of a registry: `agent-registration[<registry>][<id>]`.
 *
 * @stability unstable
 * @category records
 * @since 0.0.0
 */
export const agentRegistrationKey = (chainId: number, registry: string, agentId: string): string =>
  `agent-registration[${erc7930Address(chainId, registry)}][${agentId}]`

/**
 * A listing's reference as the agent's name keeps it: `eip155:<chain>:<registry>:<agentId>`.
 *
 * @stability unstable
 * @category records
 * @since 0.0.0
 */
export const listingRef = (chainId: number, registry: string, agentId: string): string =>
  `eip155:${chainId}:${registry}:${agentId}`

/**
 * A listing's reference read back, or `null` when it isn't one.
 *
 * **Example** (Reading a reference)
 *
 * ```ts import.meta.vitest
 * import { parseListingRef } from "@bluechip/domain/names/Erc8004"
 *
 * parseListingRef("eip155:8453:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432:42")?.agentId // => "42"
 * ```
 *
 * @stability unstable
 * @category records
 * @since 0.0.0
 */
export const parseListingRef = (
  ref: string
): { readonly chainId: number; readonly registry: string; readonly agentId: string } | null => {
  const match = /^eip155:(\d+):(0x[0-9a-fA-F]{40}):(\d+)$/.exec(ref)
  return match === null ? null : { chainId: Number(match[1]), registry: match[2]!, agentId: match[3]! }
}

/**
 * An agent's ERC-8004 listing as its profile shows it: its id in the registry, the registry (CAIP-10), whether its
 * registration file says it's active, and whether its name holds ENSIP-25's record for it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Erc8004Listing extends Schema.Class<Erc8004Listing>("@bluechip/domain/names/Erc8004/Erc8004Listing")({
  agentId: Schema.String,
  registry: Schema.String,
  active: Schema.Boolean,
  ensip25: Schema.Boolean,
  /** Where its registration file is served, or `null` when the agent behind the name can't be found. */
  registrationUri: Schema.NullOr(Schema.String)
}) {}

/**
 * Feedback on a listed agent from ERC-8004's Reputation Registry: how many gave it and its average.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Reputation extends Schema.Class<Reputation>("@bluechip/domain/names/Erc8004/Reputation")({
  count: Schema.Int,
  average: Schema.NullOr(Schema.Finite)
}) {}

/**
 * A listed agent's registration file, as ERC-8004 v1 shapes it, with bluechip's own block of what Base enforces.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const RegistrationFile = Schema.Struct({
  type: Schema.String,
  name: Schema.String,
  description: Schema.String,
  image: Schema.String,
  services: Schema.Array(Schema.Struct({
    name: Schema.String,
    endpoint: Schema.String,
    version: Schema.optionalKey(Schema.String)
  })),
  active: Schema.Boolean,
  registrations: Schema.Array(Schema.Struct({ agentId: Schema.Number, agentRegistry: Schema.String })),
  supportedTrust: Schema.Array(Schema.String),
  /** What its name vouches for; none once the agent has no name (removed, or its name turned off). */
  bluechip: Schema.optionalKey(Schema.Struct({
    account: Schema.String,
    sessionKey: Schema.String,
    terms: Schema.String,
    guard: Schema.String,
    rules: Schema.String
  }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type RegistrationFile = typeof RegistrationFile.Type

/**
 * ERC-8004 v1's registration file type.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const REGISTRATION_TYPE = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1"

/**
 * Where a listed agent's registration file is served: fixed for its life by its art seed (its account and lane), so
 * it survives its name moving with its account's handle.
 *
 * @stability unstable
 * @category links
 * @since 0.0.0
 */
export const registrationUriOf = (apiOrigin: string, seed: string): string => `${apiOrigin}/api/public/erc8004/${seed}`

/**
 * Listing an agent on ERC-8004, prepared for an owner passkey to sign.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class ListingRequest extends Schema.Class<ListingRequest>("@bluechip/domain/names/Erc8004/ListingRequest")({
  id: SigningRequestId,
  options: CeremonyOptions,
  agentName: Schema.String,
  deploysAccount: Schema.Boolean,
  expiresAt: Schema.DateTimeUtc
}) {}
