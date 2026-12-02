import type { Device } from "@bluechip/domain/Account"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { securityReactivityKey } from "../../../lib/api/client.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { devicesAtom, signOutDeviceAtom, signOutOthersAtom } from "../atoms/security.ts"
import { deviceDescription } from "../model/securityText.ts"

const isPhone = (device: Device) => /iPhone|Android|iPad/.test(device.device)

/** The browsers signed in to the account: sign out one you don't know, or every one but this. */
export function DevicesCard() {
  const devices = useAtomValue(devicesAtom)
  const refresh = useAtomRefresh(devicesAtom)
  const signOutOthers = useAtomSet(signOutOthersAtom, { mode: "promise" })
  const [signingOutOthers, setSigningOutOthers] = useState(false)

  const list = AsyncResult.isSuccess(devices) ? devices.value : []
  const others = list.filter((device) => !device.current).length
  const timeZone = localTimeZone()

  const signOutEveryOther = () => {
    setSigningOutOthers(true)
    signOutOthers({ reactivityKeys: [securityReactivityKey] }).then(
      () => toast.success("Every other device is signed out"),
      () => toast.error("Your other devices are still signed in", { description: "Try again." })
    ).finally(() => setSigningOutOthers(false))
  }

  return (
    <SettingsSection
      title="Devices"
      illustration="devices"
      description="Every browser signed in to your account. Sign out one you don't know."
    >
      {AsyncResult.isFailure(devices) ?
        <LoadProblem what="your devices" onRetry={refresh} size="sm" className="my-4" /> :
        !AsyncResult.isSuccess(devices) ?
        (
          <div aria-busy className="grid gap-3 py-3.5">
            <SkeletonBlock className="h-[38px] w-full" />
            <SkeletonBlock className="h-[38px] w-full" />
          </div>
        ) :
        list.map((device) => <DeviceRow key={device.id} device={device} timeZone={timeZone} />)}
      {others > 0 ?
        (
          <SettingsRow title="Sign out everywhere else" description="Keeps this device signed in.">
            <Button variant="secondary" size="sm" loading={signingOutOthers} onClick={signOutEveryOther}>
              <Icon name="logout" size={14} />Sign out others
            </Button>
          </SettingsRow>
        ) :
        null}
    </SettingsSection>
  )
}

/** One signed-in browser, signed out on its own: signing out two at once signs out both. */
function DeviceRow({ device, timeZone }: Readonly<{ device: Device; timeZone: string }>) {
  const signOut = useAtomSet(signOutDeviceAtom(device.id), { mode: "promise" })
  const [busy, setBusy] = useState(false)

  return (
    <SettingsRow
      icon={isPhone(device) ? "phone" : "desktop"}
      title={
        <>
          {device.device}
          {device.current ?
            <StatusPill tone="info">This device</StatusPill> :
            null}
        </>
      }
      description={deviceDescription(device, timeZone)}
    >
      {device.current ?
        null :
        (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sign out ${device.device}`}
            loading={busy}
            onClick={() => {
              setBusy(true)
              signOut().then(
                () => toast.success(`${device.device} is signed out`),
                () => toast.error(`${device.device} is still signed in`, { description: "Try again." })
              ).finally(() => setBusy(false))
            }}
          >
            Sign out
          </Button>
        )}
    </SettingsRow>
  )
}
