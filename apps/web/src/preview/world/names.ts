// The preview world's names under bchip.eth: yours (typical and heavy have one, a new person and a starter don't) and
// the handles taken now, by someone else or by you; and the names sending resolves, under bchip.eth and outside it.
import type { Address } from "@bluechip/domain/Ids"
import { agentLabel } from "@bluechip/domain/names/AgentName"
import { AccountName, NAME_PARENT, nextChangeAt, type PrimaryNameStatus } from "@bluechip/domain/names/Name"
import { chooseRecipient, fullNameOf, isBluechipName, type Recipient } from "@bluechip/domain/names/Recipient"
import * as DateTime from "effect/DateTime"
import { OWN_WALLET } from "./account/notifications.ts"
import { ACCOUNT_ADDRESS, type Cast } from "./cast.ts"

export interface NamesSlice {
  /** Yours, `null` without one. */
  mine: AccountName | null
  /** Every handle someone has now, yours included. */
  taken: Set<string>
  /** Whether your account shows as your name on Base. */
  primary: PrimaryNameStatus
  /** Your agents' labels under your handle (`momentum.alice`), by agent id: the ones named. */
  agentLabels: Map<string, string>
  /** The labels whose records no longer match the chain, as a tampered name's would. */
  mismatched: Set<string>
  /** The named agents their owner made private (a named agent is public by default), by agent id. */
  private: Set<string>
  /** The agents listed on ERC-8004, by agent id: their id in the registry. */
  listed: Map<string, string>
  /** Your public profile's settings (`/u/<handle>`). */
  profile: { public: boolean; bio: string | null; allocation: boolean }
}

/** ERC-8004's Identity Registry, at the same address on every chain. */
export const ERC8004_REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"

/** Someone else's: free-looking handles the field finds taken. */
const OTHERS = ["alice", "bob", "alex", "sam", "jordan", "moonshot", "tothemoon"]

/** Your name: `handle`, claimed at `changedAt`, as of `now`. */
export const accountNameOf = (handle: string, changedAt: DateTime.Utc, now: DateTime.Utc): AccountName =>
  new AccountName({
    name: `${handle}.${NAME_PARENT}`,
    handle,
    changedAt,
    nextChangeAt: nextChangeAt(changedAt, now)
  })

export const makeNames = (cast: Cast, now: Date): NamesSlice => {
  const at = DateTime.fromDateUnsafe(now)
  // Typical's was claimed 12 days ago, so it can't change yet; heavy's (a long one, to see it shortened) two months
  // ago, so it can.
  const mine = cast.scenario === "typical" ?
    accountNameOf("bluefin", DateTime.subtract(at, { days: 12 }), at) :
    cast.scenario === "heavy" ?
    accountNameOf("longviewfromthehillsabovethebay", DateTime.subtract(at, { days: 61 }), at) :
    null

  // Typical's shows on Base; heavy's was never set.
  const primary = cast.scenario === "typical" ? "shown" : "notShown"
  return {
    mine,
    taken: new Set([...OTHERS, ...(mine === null ? [] : [mine.handle])]),
    primary,
    agentLabels: new Map(),
    mismatched: new Set(),
    private: new Set(),
    listed: new Map(),
    // Typical's profile is public with a bio and what it holds; heavy's is off.
    profile: cast.scenario === "typical" ?
      { public: true, bio: "Long-term, mostly chips. Agents do the rebalancing.", allocation: true } :
      { public: false, bio: null, allocation: false }
  }
}

/** A made-up address for a handle, the same each time: what its name points to. */
const addressOfHandle = (handle: string): Address => {
  let hex = ""
  for (let index = 0; hex.length < 40; index++) {
    hex += ((handle.charCodeAt(index % handle.length) + 31) * 2_654_435_761 * (index + 3)).toString(16).slice(-4)
  }
  return `0x${hex.slice(0, 40)}` as Address
}

// Names outside bchip.eth: one listing an address for every network (your own wallet's, so your deposits show it),
// and one listing only an Ethereum address.
const OUTSIDE: Readonly<Record<string, { readonly anyChain: Address | null; readonly ethereum: Address | null }>> = {
  "nick.eth": { anyChain: OWN_WALLET as Address, ethereum: OWN_WALLET as Address },
  "oldwallet.eth": { anyChain: null, ethereum: "0x5aeda56215b167893e80b4fe645ba6d5bab767de" as Address },
  "averyveryverylongname.eth": { anyChain: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc" as Address, ethereum: null }
}

/** Where sending to `typed` (a name, or a bare handle under bchip.eth) goes, or `null` when it lists no address. */
export const recipientOf = (names: NamesSlice, typed: string): Recipient | null => {
  const name = fullNameOf(typed.trim().toLowerCase())
  if (isBluechipName(name)) {
    const handle = name.slice(0, -(NAME_PARENT.length + 1))
    if (!names.taken.has(handle)) return null
    const address = handle === names.mine?.handle ? ACCOUNT_ADDRESS as Address : addressOfHandle(handle)
    return chooseRecipient(name, { base: address, anyChain: null, ethereum: address })
  }

  const listed = OUTSIDE[name]
  return listed === undefined ? null : chooseRecipient(name, { base: null, ...listed })
}

/** The name Base shows for `address`, or `null`: yours once it's shown, and the outside names' wallets. */
export const primaryNameOf = (names: NamesSlice, address: string): string | null => {
  const lower = address.toLowerCase()
  if (lower === ACCOUNT_ADDRESS.toLowerCase()) return names.primary === "shown" ? names.mine?.name ?? null : null
  const outside = Object.entries(OUTSIDE).find(([, listed]) => listed.anyChain?.toLowerCase() === lower)
  return outside?.[0] ?? null
}

/**
 * Names the account's locked agents under its handle, as their locks would have (none without a name). In heavy, the
 * second named agent's records disagree with the chain, so its profile shows a mismatch.
 */
export const nameAgents = (
  names: NamesSlice,
  cast: Cast,
  agents: ReadonlyArray<{ readonly id: string; readonly name: string; readonly status: string }>
) => {
  if (names.mine === null) return
  for (const agent of agents) {
    if (agent.status === "draft" || agent.status === "removed") continue
    names.agentLabels.set(agent.id, agentLabel(agent.name, names.mine.handle, new Set(names.agentLabels.values())))
  }
  const second = [...names.agentLabels.values()][1]
  if (cast.scenario === "heavy" && second !== undefined) names.mismatched.add(second)

  // The first named agent is on ERC-8004 already; the others aren't listed.
  const first = [...names.agentLabels.keys()][0]
  if (first !== undefined) names.listed.set(first, cast.scenario === "heavy" ? "1287" : "42")
}
