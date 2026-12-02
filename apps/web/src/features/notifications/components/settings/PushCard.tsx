import type { PushDevice } from "@bluechip/domain/push/Push"
import { Button } from "@bluechip/ui/components/button"
import { Switch } from "@bluechip/ui/components/switch"
import { toast } from "@bluechip/ui/components/toast"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { removePushDeviceAtom } from "../../atoms/notifications.ts"
import { type PushState, usePushDevice } from "../../hooks/usePushDevice.ts"

// This device's push, said under the card's title beside its switch.
const SAID: Readonly<Record<PushState, string>> = {
  loading: "Each device opts in on its own.",
  unsupported: "This browser can't show them. On iPhone, add bluechip to your Home Screen.",
  unavailable: "Not set up on this server yet.",
  blocked: "Blocked for bluechip in your browser's site settings.",
  off: "Each device opts in on its own.",
  on: "On for this device, even with bluechip closed."
}

/** Push, device by device: this browser's opt-in, and the other devices that opted in. */
export function PushCard() {
  const push = usePushDevice()

  return (
    <SettingsSection
      title="Push notifications"
      description={push.failed ? "That didn't work. Nothing changed, so try again." : SAID[push.state]}
      illustration="phone"
      action={
        <Switch
          checked={push.state === "on"}
          disabled={push.busy || (push.state !== "on" && push.state !== "off")}
          aria-label="Push on this device"
          onCheckedChange={(on) => on ? push.turnOn() : push.turnOff()}
        />
      }
    >
      {push.others.map((device) => <OtherDevice key={device.id} device={device} />)}
    </SettingsSection>
  )
}

/** Another device that gets push, removed on its own: removing two at once removes both. */
function OtherDevice({ device }: Readonly<{ device: PushDevice }>) {
  const remove = useAtomSet(removePushDeviceAtom(device.id), { mode: "promise" })
  const [busy, setBusy] = useState(false)

  return (
    <SettingsRow title={device.device} description="Gets push notifications.">
      <Button
        variant="ghost"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true)
          remove().then(
            () => setBusy(false),
            () => {
              setBusy(false)
              toast.error(`${device.device} still gets push notifications`, { description: "Try again." })
            }
          )
        }}
      >
        Remove
      </Button>
    </SettingsRow>
  )
}
