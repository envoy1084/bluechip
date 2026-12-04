// An agent's ERC-8004 listing in the app's words and links: where its token and registration file are, what listing
// means, and the feedback it has had.
import type { Erc8004Listing, Reputation } from "@bluechip/domain/names/Erc8004"

/** What listing an agent means, said wherever it's offered. */
export const LISTING_EXPLAINER =
  "Adds it to ERC-8004, the shared onchain directory of AI agents. It can't be removed later, only marked inactive."

/** The registry in a listing's CAIP-10 reference (`eip155:8453:0x8004…`): its chain and address, or `null`. */
export const registryOf = (
  registry: string
): { readonly chainId: number; readonly address: string } | null => {
  const match = /^eip155:(\d+):(0x[0-9a-fA-F]{40})$/.exec(registry)
  return match === null ? null : { chainId: Number(match[1]), address: match[2]! }
}

/** The listing's token on Basescan (Base Sepolia's for paper money), or `null` when its registry can't be read. */
export const listingTokenUrl = (listing: Pick<Erc8004Listing, "registry" | "agentId">): string | null => {
  const registry = registryOf(listing.registry)
  if (registry === null) return null
  const explorer = registry.chainId === 84532 ? "https://sepolia.basescan.org" : "https://basescan.org"
  return `${explorer}/nft/${registry.address}/${listing.agentId}`
}

/** Its feedback in ERC-8004's Reputation Registry: "No feedback yet", or "7 ratings, averaging 4.6". */
export const reputationText = (reputation: Pick<Reputation, "count" | "average"> | null): string => {
  if (reputation === null || reputation.count === 0) return "No feedback yet"
  const ratings = reputation.count === 1 ? "1 rating" : `${reputation.count} ratings`
  return reputation.average === null ? ratings : `${ratings}, averaging ${Number(reputation.average.toFixed(1))}`
}
