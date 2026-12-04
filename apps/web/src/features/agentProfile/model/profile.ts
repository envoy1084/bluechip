// An agent's public profile in words: each value the check compared, where to read it on Basescan, what the verdict
// means, and where the agent stands.
import type { AgentProfile } from "@bluechip/domain/names/AgentName"
import type { ChainCheckRow } from "@bluechip/ui/bluechip/chain-check"

/** An address's page on Basescan, for the chain the agent is on (Base Sepolia for paper money). */
export const explorerAddressUrl = (chainId: number, address: string): string =>
  `${chainId === 84532 ? "https://sepolia.basescan.org" : "https://basescan.org"}/address/${address}`

/** The values anyone can check on Basescan, in the check's order, the one that disagreed marked. */
export const profileRows = (profile: AgentProfile): ReadonlyArray<ChainCheckRow> => {
  const at = (address: string) => explorerAddressUrl(profile.chainId, address)
  const mismatch = profile.check.mismatch

  return [
    {
      label: "Account address",
      value: profile.account,
      hint: "Holds its money",
      href: at(profile.account)
    },
    {
      label: "Session key",
      value: profile.sessionKey,
      hint: "Signs its trades",
      href: at(profile.sessionKey)
    },
    {
      label: "Configuration",
      value: profile.config,
      hint: "Its limits on Base",
      href: at(profile.config),
      ...(mismatch === "config" ? { mismatch: true } : {})
    },
    {
      label: "Terms",
      value: profile.terms,
      hint: "Its limits' fingerprint",
      ...(mismatch === "terms" ? { mismatch: true } : {})
    },
    {
      label: "Guard",
      value: profile.guard,
      hint: "Checks every trade",
      href: at(profile.guard)
    },
    { label: "Rules engine", value: profile.rules, hint: "bluechip's contracts" }
  ]
}

/** What the verdict means, in a sentence. */
export const checkSummary = (check: AgentProfile["check"]): string => {
  if (check.status === "verified") {
    return "Its records match what Base holds for its session, so Base enforces the limits they point to."
  }
  if (check.status === "mismatch") {
    const what = check.mismatch === "config" ? "configuration" : "terms"
    return `Its ${what} record doesn't match what Base holds for its session. Don't rely on this name's records.`
  }
  return "Base or its records couldn't be read just now. Try again in a moment."
}

/** Where it stands, as its pill says it. */
export const PROFILE_STATUS: Readonly<
  Record<AgentProfile["status"], { readonly label: string; readonly tone: "positive" | "attention" | "neutral" }>
> = {
  active: { label: "Active", tone: "positive" },
  paused: { label: "Paused", tone: "attention" },
  expired: { label: "Ran out", tone: "neutral" }
}
