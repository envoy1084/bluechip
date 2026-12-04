import type { ReactNode } from "react"
import { Button } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { SettingsRow } from "../layout/settings-section.tsx"
import { StatusPill } from "./status-pill.tsx"

/**
 * Whether Base shows the account as its name: shown, not shown, being read (`checking`), couldn't be read
 * (`unknown`), or just sent and landing (`showing`).
 */
export type NameOnBaseStatus = "shown" | "notShown" | "checking" | "unknown" | "showing"

export interface NameOnBaseProps {
  readonly status: NameOnBaseStatus
  /** What it means for you, under the title. */
  readonly description?: ReactNode
  /** Asks for Face ID and sends it; offered while it's not shown or couldn't be read. */
  readonly onShow?: () => void
  /** While Face ID or sending runs. */
  readonly busy?: boolean
  /** Why showing it didn't go; a cancelled Face ID is `quiet`. */
  readonly problem?: { readonly text: string; readonly quiet: boolean } | undefined
}

/**
 * A settings row saying whether Base shows the account as its name under bchip.eth (wallets and Basescan read it),
 * with Show on Base while it doesn't. "Couldn't check" stays quiet and still offers the button.
 */
export function NameOnBase({ status, description, onShow, busy = false, problem }: NameOnBaseProps) {
  const offered = status === "notShown" || status === "unknown"

  return (
    <div data-slot="name-on-base" data-status={status}>
      <SettingsRow
        title="Shown on Base"
        description={
          <>
            {description}
            {problem === undefined ?
              null :
              (
                <span
                  role={problem.quiet ? undefined : "alert"}
                  className={problem.quiet ? "block" : "block text-loss"}
                >
                  {problem.text}
                </span>
              )}
          </>
        }
      >
        <div className="flex items-center gap-2">
          {status === "checking" ? <SkeletonBlock className="h-6 w-20 rounded-full" /> : null}
          {status === "shown" ? <StatusPill tone="positive" icon="check">Shown</StatusPill> : null}
          {status === "showing" ? <StatusPill tone="pending" dot="live">Showing</StatusPill> : null}
          {status === "notShown" ? <span className="text-label-sm text-g-500">Not shown</span> : null}
          {status === "unknown" ? <span className="text-label-sm text-g-500">Couldn't check</span> : null}
          {offered ?
            (
              <Button variant="secondary" size="sm" loading={busy} onClick={onShow}>
                <Icon name="face-id" size={14} />Show on Base
              </Button>
            ) :
            null}
        </div>
      </SettingsRow>
    </div>
  )
}
