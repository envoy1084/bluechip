import { accountArtSeed } from "@bluechip/domain/art/Art"
import { type AccountName, NAME_PARENT } from "@bluechip/domain/names/Name"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"

/**
 * A name just claimed or changed while it's set on Base: from the claim until Face ID is done, so the screen behind it
 * (which already knows the name) doesn't show before the prompt that sets it.
 */
export function SettingNameOnBase({ name, address }: Readonly<{ name: AccountName; address: string }>) {
  return (
    <div aria-busy className="grid gap-4">
      <NamePreview seed={accountArtSeed(address)} handle={name.handle} parent={NAME_PARENT} address={address} />
      <p className="text-body-sm text-g-600">It's yours. Confirm with Face ID to show it on Base.</p>
      <Button size="lg" className="w-full" loading disabled>
        <Icon name="face-id" size={16} />Waiting for Face ID
      </Button>
    </div>
  )
}
