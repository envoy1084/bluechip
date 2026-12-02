// Who pays a trade's gas, in people's words: each gas setting's name (the setting itself is `GasModePicker`), and who
// paid a trade's.
import type { GasMode, Payer } from "@bluechip/domain/gas/Gas"

/** Each gas setting's name, as a sentence or a summary says it. */
export const GAS_MODE_WORDS: Readonly<Record<GasMode, string>> = {
  sponsoredFirst: "Sponsored, then your cash",
  usdcOnly: "Always from your cash",
  sponsoredOnly: "Sponsored only"
}

/** Who paid a trade's gas, after its amount: "$0.02, paid by bluechip". */
export const PAYER_WORDS: Readonly<Record<Payer, string>> = {
  sponsored: "paid by bluechip",
  usdc: "paid from your cash",
  account: "paid from your account"
}
