// The security page as `SecurityScreen` lays it out: the passkeys that own the account, the recovery key, and the
// devices signed in. Owner changes are signed with Face ID in a dialog that turns into where Base has the change.
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@bluechip/ui/components/alert-dialog"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { type ReactElement, type ReactNode, useState } from "react"
import { AppScreen, SettingsRow, SettingsSection } from "../account-frames/AppScreen.tsx"
import { faceId } from "../account-frames/faceId.ts"

export type RecoveryState = "none" | "ready" | "asked" | "cancelled"

/**
 * A change of the account's owners or recovery signed with Face ID (`SignedChangeDialog` in the web): what it does,
 * Keep and the Face ID button, then the Outcome while Base takes it and once it did.
 */
export function SignedChangeDialog(
  {
    trigger,
    triggerLabel,
    danger = false,
    title,
    description,
    action,
    pending,
    done,
    doneDescription,
    keep = "Keep it"
  }: {
    readonly trigger: ReactElement
    readonly triggerLabel: ReactNode
    readonly danger?: boolean
    readonly title: string
    readonly description: string
    readonly action: string
    readonly pending: string
    readonly done: string
    readonly doneDescription: string
    readonly keep?: string
  }
) {
  const [landing, setLanding] = useState<"asking" | "pending" | "landed">("asking")
  const send = async () => {
    await faceId()
    setLanding("pending")
    setTimeout(() => setLanding("landed"), 1800)
  }

  return (
    <AlertDialog onOpenChange={(open) => open || setLanding("asking")}>
      <AlertDialogTrigger render={trigger}>{triggerLabel}</AlertDialogTrigger>
      <AlertDialogContent>
        {landing === "asking" ?
          (
            <>
              <AlertDialogIcon
                name={danger ? "trash" : "face-id"}
                {...(danger
                  ? {}
                  : { className: "bg-blue-50 text-blue shadow-[inset_0_0_0_1px_var(--color-info-line)]" })}
              />
              <AlertDialogHeader>
                <AlertDialogTitle>{title}</AlertDialogTitle>
                <AlertDialogDescription>{description}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-nowrap items-start max-[480px]:*:flex-none">
                <AlertDialogCancel className="shrink-0">{keep}</AlertDialogCancel>
                <PasskeyButton className="min-w-0 flex-1" doneLabel="Sent" onAuthenticate={send}>
                  {action}
                </PasskeyButton>
              </AlertDialogFooter>
            </>
          ) :
          (
            <Outcome
              tone={landing === "landed" ? "success" : "pending"}
              size="card"
              title={landing === "landed" ? done : pending}
              description={landing === "landed" ? doneDescription : "Base takes it in a few seconds."}
              actions={landing === "landed" ? <AlertDialogCancel>Done</AlertDialogCancel> : undefined}
            />
          )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function PasskeysCard({ single = false }: { readonly single?: boolean }) {
  return (
    <SettingsSection
      title="Passkeys"
      illustration="passkey"
      description="Each passkey signs in and approves with Face ID or a fingerprint. Any one of them is enough."
    >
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
        {single ? null : (
          <SignedChangeDialog
            trigger={<Button variant="ghost" size="sm" className="text-loss" aria-label="Remove iCloud Keychain" />}
            triggerLabel="Remove"
            danger
            title="Remove iCloud Keychain?"
            description="This device signs in with it. It can no longer sign in or approve anything, and every device signed in with it is signed out, this one too: you'll sign in again with another passkey."
            action="Remove with Face ID"
            pending="Removing the passkey"
            done="The passkey is removed"
            doneDescription="It no longer signs for your account."
          />
        )}
      </SettingsRow>
      {single ?
        null :
        (
          <SettingsRow icon="face-id" title="YubiKey 5C" description="On one device only, added 20 Nov 2026">
            <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove YubiKey 5C">Remove</Button>
          </SettingsRow>
        )}
      <SettingsRow
        title="Add a passkey"
        description={single ?
          "You have one passkey. Add another so losing this device never locks you out." :
          "On this device, another one by scanning its code, or a hardware key."}
      >
        <SignedChangeDialog
          trigger={<Button variant="secondary" size="sm" />}
          triggerLabel={
            <>
              <Icon name="plus" size={14} />Add a passkey
            </>
          }
          title="Add a passkey"
          keep="Not now"
          description="Make it on this device, your phone or a hardware key, then approve it with Face ID."
          action="Add with Face ID"
          pending="Adding the passkey"
          done="The passkey is added"
          doneDescription="It signs in and approves like your other passkeys."
        />
      </SettingsRow>
    </SettingsSection>
  )
}

const RECOVERY_KEY = {
  title: "Pixel 9 recovery key",
  description:
    "Ready since 14 Nov 2026. It can replace your passkeys 48 hours after it asks, and you're told on every channel so you can cancel."
}

export function RecoveryCard({ state }: { readonly state: RecoveryState }) {
  return (
    <SettingsSection
      title="Recovery"
      illustration="key"
      description="A recovery key gets you back in if you lose every passkey, 48 hours after it asks."
    >
      {state === "asked" ?
        (
          <Alert variant="destructive" className="my-3.5">
            <AlertDescription className="grid gap-3">
              <span>
                <b className="block">Someone asked to recover your account</b>
                Your recovery key asked on Mon 30 Nov to replace your passkeys with Chrome on Windows. It can go through
                on Wed 2 Dec, 09:40, in 34 h. Cancel it if this wasn't you.
              </span>
              <span>
                <Button variant="danger" size="sm">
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
            description="A recovery asked for on Mon 30 Nov was cancelled from Telegram on Mon 30 Nov, 10:02."
          />
        ) :
        null}
      <SettingsRow
        icon="key"
        title={state === "none" ? "No recovery key yet" : RECOVERY_KEY.title}
        description={state === "none" ?
          "Keep one on another device or a hardware key. If it ever asks to recover your account, you have 48 hours to cancel." :
          state === "asked" ?
          "Remove it if you didn't ask for this recovery." :
          RECOVERY_KEY.description}
      >
        {state === "none" ?
          (
            <SignedChangeDialog
              trigger={<Button variant="secondary" size="sm" />}
              triggerLabel={
                <>
                  <Icon name="plus" size={14} />Set up a recovery key
                </>
              }
              title="Set up a recovery key"
              keep="Not now"
              description="Make a passkey on your phone or a hardware key and keep it safe. It can only ask to replace your passkeys, and you have 48 hours to cancel."
              action="Lock with Face ID"
              pending="Locking your recovery key"
              done="Your recovery key is ready"
              doneDescription="Keep it apart from this device. Sign in at bluechip's recovery page with it if you ever lose every passkey."
            />
          ) :
          (
            <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove Pixel 9 recovery key">
              Remove
            </Button>
          )}
      </SettingsRow>
    </SettingsSection>
  )
}

export function DevicesCard() {
  return (
    <SettingsSection
      title="Devices"
      illustration="devices"
      description="Every browser signed in to your account. Sign out one you don't know."
    >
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
      <SettingsRow
        icon="phone"
        title="Safari on iPhone"
        description="Signed in with iCloud Keychain, last seen Sun 29 Nov, 21:40"
      >
        <Button variant="ghost" size="sm" aria-label="Sign out Safari on iPhone">Sign out</Button>
      </SettingsRow>
      <SettingsRow title="Sign out everywhere else" description="Keeps this device signed in.">
        <Button variant="secondary" size="sm">
          <Icon name="logout" size={14} />Sign out others
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}

export function SecurityScreen({ recovery = "ready" }: { readonly recovery?: RecoveryState }) {
  return (
    <AppScreen title="Security">
      <PasskeysCard />
      <RecoveryCard state={recovery} />
      <DevicesCard />
    </AppScreen>
  )
}
