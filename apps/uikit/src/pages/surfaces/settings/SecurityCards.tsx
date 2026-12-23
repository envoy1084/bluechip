// The security page's cards (`features/security/components/` in the web): the passkeys that own the account, the
// recovery key and the devices signed in. Owner changes are signed with Face ID in `SignedChangeDialog`. Every
// passkey, device and date is an example.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { type ChangeWords, SignedChangeDialog } from "./SignedChange.tsx"

/** A security card's list before it's read, or when it can't be: a skeleton, or a retry. */
function Waiting({ what, rows, failed }: { readonly what: string; readonly rows: 1 | 2; readonly failed: boolean }) {
  if (failed) return <LoadProblem what={what} onRetry={() => undefined} size="sm" className="my-4" />
  return (
    <div aria-busy className="grid gap-3 py-3.5">
      <SkeletonBlock className="h-[38px] w-full" />
      {rows === 2 ? <SkeletonBlock className="h-[38px] w-full" /> : null}
    </div>
  )
}

export type PasskeysState = "two" | "one" | "adding" | "removing" | "leftBehind" | "addFails" | "loading" | "failed"

const ADD: ChangeWords = {
  title: "Add a passkey",
  keep: "Not now",
  description: "Make it on this device, your phone or a hardware key, then approve it with Face ID.",
  action: "Add with Face ID",
  pending: "Adding the passkey",
  done: "The passkey is added",
  doneDescription: "It signs in and approves like your other passkeys.",
  failed: "The passkey wasn't added"
}

const removeWords = (label: string, current: boolean): ChangeWords => ({
  danger: true,
  title: `Remove ${label}?`,
  description: current ?
    "This device signs in with it. It can no longer sign in or approve anything, and every device signed in with it is signed out, this one too: you'll sign in again with another passkey." :
    "It can no longer sign in or approve anything, and devices signed in with it are signed out.",
  action: "Remove with Face ID",
  pending: "Removing the passkey",
  done: "The passkey is removed",
  doneDescription: "It no longer signs for your account.",
  failed: "The passkey wasn't removed"
})

/** The passkeys that own the account: any one signs. Add one, or remove one with Face ID, never the last. */
export function PasskeysCard({ state }: { readonly state: PasskeysState }) {
  const [adding, setAdding] = useState(false)
  const two = state !== "one" && state !== "loading" && state !== "failed"
  const second = state === "adding" ?
    "Being added. Base takes it in a few seconds." :
    state === "removing" ?
    "Being removed. Base takes it in a few seconds." :
    "On one device only, added 20 Nov 2026"
  const settled = state !== "adding" && state !== "removing"

  return (
    <SettingsSection
      title="Passkeys"
      illustration="passkey"
      description="Any one of them signs in and approves."
      action={
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          <Icon name="plus" size={14} />Add a passkey
        </Button>
      }
    >
      {state === "loading" || state === "failed" ?
        <Waiting what="your passkeys" rows={1} failed={state === "failed"} /> :
        (
          <>
            <SettingsRow
              icon="face-id"
              title={
                <>
                  iCloud Keychain
                  <StatusPill tone="info">This device</StatusPill>
                </>
              }
              description="Synced to your other devices, added 12 Nov 2026, last used 30 Nov 2026"
            >
              {two && settled ?
                (
                  <SignedChangeDialog
                    trigger={
                      <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove iCloud Keychain" />
                    }
                    triggerLabel="Remove"
                    words={removeWords("iCloud Keychain", true)}
                  />
                ) :
                null}
            </SettingsRow>
            {two ?
              (
                <SettingsRow icon="face-id" title="YubiKey 5C" description={second}>
                  {settled ?
                    (
                      <SignedChangeDialog
                        trigger={
                          <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove YubiKey 5C" />
                        }
                        triggerLabel="Remove"
                        words={removeWords("YubiKey 5C", false)}
                      />
                    ) :
                    null}
                </SettingsRow>
              ) :
              null}
          </>
        )}
      <SignedChangeDialog
        open={adding}
        onClose={() => setAdding(false)}
        words={ADD}
        cancels={state === "leftBehind"}
        leftBehind={state === "leftBehind"}
        ends={state === "addFails" ? "failed" : "landed"}
      />
    </SettingsSection>
  )
}

export type RecoveryState = "none" | "ready" | "asked" | "due" | "cancelled" | "locking" | "removing"

const ASKED = "Your recovery key asked on Mon 30 Nov to replace your passkeys with a new one."

const SET_UP: ChangeWords = {
  title: "Set up a recovery key",
  keep: "Not now",
  description:
    "Make a passkey on your phone or a hardware key and keep it safe. It can only ask to replace your passkeys, and you have 48 hours to cancel.",
  action: "Lock with Face ID",
  pending: "Locking your recovery key",
  done: "Your recovery key is ready",
  doneDescription:
    "Keep it apart from this device. Sign in at bluechip's recovery page with it if you ever lose every passkey.",
  failed: "Your recovery key wasn't set up"
}

const REMOVE_KEY: ChangeWords = {
  danger: true,
  title: "Remove your recovery key?",
  description: "Without it, losing every passkey means losing access to your account. A recovery under way ends too.",
  action: "Remove with Face ID",
  pending: "Removing your recovery key",
  done: "Your recovery key is removed",
  doneDescription: "It can no longer recover your account.",
  failed: "Your recovery key wasn't removed"
}

/** The recovery key: set it up or remove it with Face ID. A recovery asked for shows here with Cancel, no Face ID. */
export function RecoveryCard({ state: initial }: { readonly state: RecoveryState }) {
  const [state, setState] = useState(initial)
  const [settingUp, setSettingUp] = useState(false)
  const cancellable = state === "asked" || state === "due"
  const key = state === "none" ?
    null :
    state === "locking" ?
    { title: "Locking your recovery key", description: "It's ready once Base takes it." } :
    state === "removing" ?
    { title: "Removing your recovery key", description: "Base takes it in a few seconds." } :
    cancellable ?
    { title: "Pixel 9 recovery key", description: "Remove it if you didn't ask for this recovery." } :
    {
      title: "Pixel 9 recovery key",
      description:
        "Ready since 14 Nov 2026. It can replace your passkeys 48 hours after it asks, and you're told on every channel so you can cancel."
    }

  return (
    <SettingsSection
      title="Recovery"
      illustration="key"
      description="Gets you back in if you lose every passkey."
      action={key === null ?
        (
          <Button variant="secondary" size="sm" onClick={() => setSettingUp(true)}>
            <Icon name="plus" size={14} />Set up a recovery key
          </Button>
        ) :
        undefined}
    >
      {cancellable ?
        (
          <Alert variant="destructive" className="my-3.5">
            <AlertDescription className="grid gap-3">
              <span>
                <b className="block">
                  {state === "due" ? "Someone can recover your account now" : "Someone asked to recover your account"}
                </b>
                {state === "due" ?
                  `${ASKED} Its 48 hours are up, so it can go through now. Cancel it if this wasn't you.` :
                  `${ASKED} It can go through on Wed 2 Dec, 09:40, in 34 h. Cancel it if this wasn't you.`}
              </span>
              <span>
                <Button variant="danger" size="sm" onClick={() => setState("cancelled")}>
                  <Icon name="stop" size={14} />Cancel recovery
                </Button>
              </span>
            </AlertDescription>
          </Alert>
        ) :
        null}
      {state === "cancelled" ?
        (
          <SettingsRow
            icon="stop"
            title="Recovery cancelled"
            description="A recovery asked for on Mon 30 Nov was cancelled in the app on Mon 30 Nov, 10:02."
          />
        ) :
        null}
      {key === null ? null : (
        <SettingsRow icon="key" title={key.title} description={key.description}>
          {state === "locking" || state === "removing" ?
            null :
            (
              <SignedChangeDialog
                trigger={
                  <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove Pixel 9 recovery key" />
                }
                triggerLabel="Remove"
                words={REMOVE_KEY}
              />
            )}
        </SettingsRow>
      )}
      <SignedChangeDialog open={settingUp} onClose={() => setSettingUp(false)} words={SET_UP} />
    </SettingsSection>
  )
}

export type DevicesState = "others" | "alone" | "loading" | "failed"

/** The browsers signed in to the account: sign out one you don't know, or every one but this. */
export function DevicesCard({ state }: { readonly state: DevicesState }) {
  const [others, setOthers] = useState(state === "others")

  return (
    <SettingsSection
      title="Devices"
      illustration="devices"
      description="Every browser signed in to your account. Sign out one you don't know."
    >
      {state === "loading" || state === "failed" ?
        <Waiting what="your devices" rows={2} failed={state === "failed"} /> :
        (
          <>
            <SettingsRow
              icon="desktop"
              title={
                <>
                  Safari on Mac
                  <StatusPill tone="info">This device</StatusPill>
                </>
              }
              description="Signed in with iCloud Keychain, last seen Mon 30 Nov, 10:14"
            />
            {others ?
              (
                <SettingsRow
                  icon="phone"
                  title="Safari on iPhone"
                  description="Signed in with iCloud Keychain, last seen Sun 29 Nov, 21:40"
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Sign out Safari on iPhone"
                    onClick={() => setOthers(false)}
                  >
                    Sign out
                  </Button>
                </SettingsRow>
              ) :
              null}
            {others ?
              (
                <SettingsRow title="Sign out everywhere else" description="Keeps this device signed in.">
                  <Button variant="secondary" size="sm" onClick={() => setOthers(false)}>
                    <Icon name="logout" size={14} />Sign out others
                  </Button>
                </SettingsRow>
              ) :
              null}
          </>
        )}
    </SettingsSection>
  )
}
