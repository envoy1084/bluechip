// Whether Settings says Base shows your name: from the server's answer (`null` while it's read, `unknown` when it
// couldn't be), and whether you just sent it.
import type { PrimaryNameStatus } from "@bluechip/domain/names/Name"
import type { NameOnBaseStatus } from "@bluechip/ui/bluechip/name-on-base"

/** The row's status; `null` where this network can't show names, so there's no row. */
export const nameOnBaseStatus = (read: PrimaryNameStatus | null, sent: boolean): NameOnBaseStatus | null => {
  if (read === "notOffered") return null
  if (read === "shown") return "shown"
  if (sent) return "showing"
  return read ?? "checking"
}
