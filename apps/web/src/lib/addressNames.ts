// Addresses shown as their names: which addresses a list asks about, and the counterparty of a transfer.
import type { Transfer } from "@bluechip/domain/portfolio/Transfer"

// The server answers at most this many addresses at once.
const MOST = 50

/** The addresses one lookup asks about: lowercased, each once, sorted, at most 50, joined by commas. */
export const addressesKey = (addresses: ReadonlyArray<string>): string =>
  [...new Set(addresses.map((address) => address.toLowerCase()))].toSorted().slice(0, MOST).join(",")

/** Who the money came from or went to: a deposit's sender, a withdrawal's recipient. */
export const counterpartyOf = (transfer: Pick<Transfer, "kind" | "from" | "to">): string =>
  transfer.kind === "deposit" ? transfer.from : transfer.to
