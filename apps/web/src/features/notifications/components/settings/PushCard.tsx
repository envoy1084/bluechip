import { Button } from "@bluechip/ui/components/button"
import { Switch } from "@bluechip/ui/components/switch"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { pushKeys, unsubscribePushAtom } from "../../atoms/notifications.ts"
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
  const remove = useAtomSet(unsubscribePushAtom, { mode: "promise" })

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
      {push.others.map((device) => (
        <SettingsRow key={device.id} title={device.device} description="Gets push notifications.">
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              remove({ params: { id: device.id }, reactivityKeys: pushKeys })}
          >
            Remove
          </Button>
        </SettingsRow>
      ))}
    </SettingsSection>
  )
}
