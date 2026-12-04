import type { Transfer } from "@bluechip/domain/portfolio/Transfer"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import type { ReactNode } from "react"

/**
 * A transfer's line by its counterparty's name ("From averyvery….bchip.eth on Base"), the name shortened to fit and
 * whole in its tooltip; `after` follows it (a time). Inside a row you press, so the name opens nothing of its own.
 */
export function TransferCounterparty(
  { transfer, name, after }: Readonly<{ transfer: Pick<Transfer, "kind">; name: string; after?: ReactNode }>
) {
  return (
    <span className="flex max-w-full min-w-0 items-baseline gap-1">
      <span className="shrink-0">{transfer.kind === "deposit" ? "From" : "To"}</span>
      <EnsName name={name} interactive={false} />
      <span className="shrink-0">on Base{after}</span>
    </span>
  )
}
