import { useId } from "react"
import { Switch } from "../components/switch.tsx"
import { SettingsRow } from "../layout/settings-section.tsx"

export interface PublicAgentRowProps {
  readonly checked: boolean
  readonly onCheckedChange?: (on: boolean) => void
  /** Why it can't be public now ("Give it a name first"): the switch is off and can't be turned. */
  readonly unavailable?: string
  /** While the change is saved. */
  readonly busy?: boolean
  /** Why the change didn't save. */
  readonly problem?: string
}

const WHAT_SHOWS =
  "Anyone can see this agent's rules, including how much it may spend a day. Not your balance or its trades."

/** Whether an agent's rules are public on its profile, with what that shows: its rules, never your money or trades. */
export function PublicAgentRow({ checked, onCheckedChange, unavailable, busy = false, problem }: PublicAgentRowProps) {
  const id = useId()
  return (
    <SettingsRow
      title={<label htmlFor={id}>Public</label>}
      description={problem ?? unavailable ?? WHAT_SHOWS}
    >
      <Switch
        id={id}
        checked={unavailable === undefined && checked}
        disabled={unavailable !== undefined || busy}
        onCheckedChange={(on) => onCheckedChange?.(on)}
      />
    </SettingsRow>
  )
}
