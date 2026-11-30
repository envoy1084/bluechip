import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Link } from "@tanstack/react-router"

/** The way back from a page settings leads to, in its top bar. */
export function BackToSettings() {
  return (
    <ButtonLink variant="ghost" size="sm" render={<Link to="/settings" />}>
      <Icon name="arrow-left" size={14} />
      <span className="max-sm:sr-only">Settings</span>
    </ButtonLink>
  )
}
