import { Icon } from "@bluechip/ui/icons/icon"
import { SUPPORT_NOTE } from "../model/adminAccess.ts"

/** Beside a change support may not make: why its button is off. */
export function SupportNote() {
  return (
    <span className="inline-flex items-center gap-1.5 text-label-sm text-g-500">
      <Icon name="eye" size={14} />
      {SUPPORT_NOTE}
    </span>
  )
}
