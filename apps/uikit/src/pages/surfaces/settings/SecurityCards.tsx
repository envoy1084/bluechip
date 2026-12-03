// The security page's cards: the passkeys that own the account, the recovery key and the devices signed in. Owner
// changes are signed with Face ID in a dialog that turns into where Base has the change.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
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
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { type ReactElement, type ReactNode, useState } from "react"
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
    keep = "Keep it",
    leftBehind = false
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
    /**
     * Example: Face ID was closed on adding a passkey already made on the device, so the dialog says what nothing
     * changed left behind (`leftBehindNote` in the web).
     */
    readonly leftBehind?: boolean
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
              {leftBehind ?
                (
                  <output className="block text-label text-g-600">
                    You cancelled Face ID. Nothing changed. The new passkey signs for nothing, so your device was asked
                    to forget it. If it still lists it, delete it.
                  </output>
                ) :
                null}
              <AlertDialogFooter className="flex-nowrap items-start max-[480px]:*:flex-none">
                <AlertDialogCancel className="shrink-0">{keep}</AlertDialogCancel>
                <PasskeyButton
                  className="min-w-0 flex-1"
                  doneLabel="Sent"
                  errorMessage={leftBehind ? null : undefined}
                  onAuthenticate={send}
                >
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

/** A security card before its list is read, or when it can't be: a skeleton, or a retry. */
export function SecurityCardWaiting(
  { title, illustration, what, failed }: {
    readonly title: string
    readonly illustration: "passkey" | "devices"
    readonly what: string
    readonly failed: boolean
  }
) {
  return (
    <SettingsSection title={title} illustration={illustration}>
      {failed ?
        <LoadProblem what={what} onRetry={() => undefined} size="sm" className="my-4" /> :
        (
          <div aria-busy className="grid gap-3 py-3.5">
            <SkeletonBlock className="h-[38px] w-full" />
            <SkeletonBlock className="h-[38px] w-full" />
          </div>
        )}
    </SettingsSection>
  )
}

export function PasskeysCard({ single = false, leftBehind = false }: {
  readonly single?: boolean
  /** Example: the add dialog after Face ID was closed on a passkey already made. */
  readonly leftBehind?: boolean
}) {
  return (
    <SettingsSection
      title="Passkeys"
      illustration="passkey"
      description="Any one of them signs in and approves."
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
            description="This device signs in with it, so you'll sign in again with another passkey."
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
            <SignedChangeDialog
              trigger={<Button variant="ghost" size="sm" className="text-loss" aria-label="Remove YubiKey 5C" />}
              triggerLabel="Remove"
              danger
              title="Remove YubiKey 5C?"
              description="It can no longer sign in or approve anything."
              action="Remove with Face ID"
              pending="Removing the passkey"
              done="The passkey is removed"
              doneDescription="It no longer signs for your account."
            />
          </SettingsRow>
        )}
      <SettingsRow
        title="Add a passkey"
        description={single ?
          "Add another so losing this device never locks you out." :
          "On this device, another one, or a hardware key."}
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
          leftBehind={leftBehind}
          description="On this device, your phone or a hardware key."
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
  description: "Ready since 14 Nov 2026."
}

export function RecoveryCard({ state: initial }: { readonly state: RecoveryState }) {
  const [state, setState] = useState(initial)
  return (
    <SettingsSection
      title="Recovery"
      illustration="key"
      description="Gets you back in if you lose every passkey, 48 hours after it asks."
    >
      {state === "asked" ?
        (
          <Alert variant="destructive" className="my-3.5">
            <AlertDescription className="grid gap-3">
              <span>
                <b className="block">Someone asked to recover your account</b>
                From Chrome on Windows. It can go through on Wed 2 Dec, 09:40, in 34 h. Cancel it if this wasn't you.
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
            description="Cancelled on Mon 30 Nov, 10:02."
          />
        ) :
        null}
      <SettingsRow
        icon="key"
        title={state === "none" ? "No recovery key yet" : RECOVERY_KEY.title}
        description={state === "none" ?
          "Keep one on another device or a hardware key." :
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
              description="A passkey on your phone or a hardware key. It can only ask to replace your passkeys."
              action="Lock with Face ID"
              pending="Locking your recovery key"
              done="Your recovery key is ready"
              doneDescription="Keep it apart from this device."
            />
          ) :
          (
            <SignedChangeDialog
              trigger={
                <Button variant="ghost" size="sm" className="text-loss" aria-label="Remove Pixel 9 recovery key" />
              }
              triggerLabel="Remove"
              danger
              title="Remove your recovery key?"
              description="Without it, losing every passkey means losing your account."
              action="Remove with Face ID"
              pending="Removing your recovery key"
              done="Your recovery key is removed"
              doneDescription="It can no longer recover your account."
            />
          )}
      </SettingsRow>
    </SettingsSection>
  )
}

export function DevicesCard() {
  const [others, setOthers] = useState(true)
  return (
    <SettingsSection title="Devices" illustration="devices" description="Sign out one you don't know.">
      <SettingsRow
        icon="desktop"
        title={
          <>
            Safari on Mac
            <StatusPill tone="info">This device</StatusPill>
          </>
        }
        description="Last seen Mon 30 Nov, 10:14"
      />
      {others ?
        (
          <SettingsRow icon="phone" title="Safari on iPhone" description="Last seen Sun 29 Nov, 21:40">
            <Button variant="ghost" size="sm" aria-label="Sign out Safari on iPhone" onClick={() => setOthers(false)}>
              Sign out
            </Button>
          </SettingsRow>
        ) :
        null}
      <SettingsRow title="Sign out everywhere else" description="Keeps this device signed in.">
        <Button variant="secondary" size="sm" disabled={!others} onClick={() => setOthers(false)}>
          <Icon name="logout" size={14} />Sign out others
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}
