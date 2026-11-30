// The kinds of thing the audit log filters by, each an action's subject (`intent.filled` is about an `intent`), and how
// an entry reads at a glance.
import type { AuditEntry } from "@bluechip/domain/audit/Audit"
import type { IconName } from "@bluechip/ui/icons/icon"

/** A kind of thing in the log's tabs: the subject the server filters by, its words and its icon. */
export interface AuditKind {
  readonly value: string
  readonly label: string
  readonly icon: IconName
}

/** The kinds, in the tabs' order. */
export const AUDIT_KINDS: ReadonlyArray<AuditKind> = [
  { value: "intent", label: "Trades", icon: "chart-line" },
  { value: "agent", label: "Agents", icon: "agent" },
  { value: "automation", label: "Automations", icon: "zap" },
  { value: "withdrawal", label: "Money", icon: "wallet" },
  { value: "auth", label: "Sign-ins", icon: "desktop" },
  { value: "owner", label: "Passkeys", icon: "key" },
  { value: "recoveryKey", label: "Recovery keys", icon: "fingerprint" },
  { value: "recovery", label: "Recovery", icon: "shield" },
  { value: "channel", label: "Chats", icon: "chat" }
]

// Entries outside the tabs: the account's start and what bluechip's team did.
const OTHER_ICONS: Readonly<Record<string, IconName>> = {
  account: "user",
  override: "scales",
  plan: "receipt",
  support: "eye"
}

/** The subject of an entry's action: the part before its dot. */
export const auditSubjectOf = (entry: Pick<AuditEntry, "action">): string => entry.action.split(".")[0]!

/** The icon an entry shows: its kind's, or its own for entries outside the tabs. */
export const auditIcon = (entry: Pick<AuditEntry, "action">): IconName => {
  const subject = auditSubjectOf(entry)
  return AUDIT_KINDS.find((kind) => kind.value === subject)?.icon ?? OTHER_ICONS[subject] ?? "activity"
}

/** How an entry reads at a glance: went well, went wrong, needs a look, or plain. */
export type AuditTone = "gain" | "loss" | "warn" | "plain"

const TONES: Readonly<Record<string, AuditTone>> = {
  "intent.filled": "gain",
  "intent.needsApproval": "warn",
  "intent.awaitingSignature": "warn",
  "agent.lock": "gain",
  "agent.revoke": "loss",
  "owner.add": "gain",
  "owner.remove": "loss",
  "recoveryKey.add": "gain",
  "recoveryKey.remove": "loss",
  "recovery.request": "warn",
  "recovery.complete": "warn",
  "channel.link": "gain",
  "support.view": "warn"
}

/** A refused or failed entry reads as gone wrong, whatever it was; the rest by their action. */
export const auditTone = (entry: Pick<AuditEntry, "action" | "outcome">): AuditTone =>
  entry.outcome === "allowed" ? TONES[entry.action] ?? "plain" : "loss"
