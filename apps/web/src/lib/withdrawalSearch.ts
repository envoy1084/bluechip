// The withdraw review's link (`withdrawalLink` in the domain): `?withdrawTo=<name or address>&withdrawAmount=<USDC in
// 6 decimals>`, as the assistant's card and chats open it; `?withdrawTo=` alone (a profile's Send money) opens the form
// with who it goes to filled in.

/** A withdrawal to fill in: who it goes to, as typed, and how much in USDC's 6 decimals. */
export interface WithdrawalSearch {
  readonly withdrawTo?: string
  readonly withdrawAmount?: string
}

/**
 * The link's values when usable: a non-empty `withdrawTo`, with a whole, positive `withdrawAmount` (the router may read
 * it as a number) or none; otherwise nothing, so a broken link opens the page as usual.
 */
export const withdrawalSearch = (search: Record<string, unknown>): WithdrawalSearch => {
  const to = typeof search["withdrawTo"] === "string" ? search["withdrawTo"].trim() : ""
  const raw = search["withdrawAmount"]
  const amount = typeof raw === "number" && Number.isSafeInteger(raw) ? String(raw) : typeof raw === "string" ? raw : ""
  if (to === "") return {}
  if (raw === undefined) return { withdrawTo: to }
  if (!/^[1-9]\d*$/.test(amount)) return {}
  return { withdrawTo: to, withdrawAmount: amount }
}
