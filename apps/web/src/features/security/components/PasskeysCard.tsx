import type { Passkey } from "@bluechip/domain/Account"
import { type PasskeyId, RequestId } from "@bluechip/domain/Ids"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { type Landing, SignedChangeDialog } from "../../../components/SignedChangeDialog.tsx"
import { localTimeZone } from "../../../lib/localTime.ts"
import { addPasskeyAtom, passkeysAtom, removePasskeyAtom } from "../atoms/security.ts"
import { changeProblem, passkeyDescription } from "../model/securityText.ts"

type Change = { readonly action: "add" } | { readonly action: "remove"; readonly passkey: Passkey }

// Where the change stands, from the live list: an added passkey is in force once active (gone if Base refused it); a
// removed one once it's gone (active again if Base refused).
const landingOf = (
  sent: PasskeyId | undefined,
  change: Change,
  passkeys: ReadonlyArray<Passkey>
): Landing | undefined => {
  if (sent === undefined) return undefined
  const found = passkeys.find((passkey) => passkey.id === sent)
  if (change.action === "add") return found === undefined ? "failed" : found.status === "active" ? "landed" : "pending"
  return found === undefined ? "landed" : found.status === "active" ? "failed" : "pending"
}

/**
 * The passkeys that own the account: any one of them signs. Add one (this device, another by its QR code, or a
 * hardware key) or remove one with Face ID, never the last.
 */
export function PasskeysCard() {
  const passkeys = useAtomValue(passkeysAtom)
  const refresh = useAtomRefresh(passkeysAtom)
  const add = useAtomSet(addPasskeyAtom, { mode: "promise" })
  const remove = useAtomSet(removePasskeyAtom, { mode: "promise" })
  const [change, setChange] = useState<Change | undefined>(undefined)
  const [sent, setSent] = useState<PasskeyId | undefined>(undefined)

  const list = AsyncResult.isSuccess(passkeys) ? passkeys.value : []
  const owners = list.filter((passkey) => passkey.status === "active").length
  const timeZone = localTimeZone()

  const send = async () => {
    if (change === undefined) return
    try {
      const requestId = RequestId.make(crypto.randomUUID())
      const passkey = change.action === "add" ?
        await add(requestId) :
        await remove({ id: change.passkey.id, requestId })
      setSent(passkey.id)
    } catch (error) {
      throw new Error(changeProblem(error), { cause: error })
    }
  }

  return (
    <SettingsSection
      title="Passkeys"
      illustration="passkey"
      description="Any one of them signs in and approves."
      action={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setSent(undefined)
            setChange({ action: "add" })
          }}
        >
          <Icon name="plus" size={14} />Add a passkey
        </Button>
      }
    >
      {AsyncResult.isFailure(passkeys) ?
        <LoadProblem what="your passkeys" onRetry={refresh} size="sm" className="my-4" /> :
        !AsyncResult.isSuccess(passkeys) ?
        (
          <div aria-busy className="grid gap-3 py-3.5">
            <SkeletonBlock className="h-[38px] w-full" />
          </div>
        ) :
        list.map((passkey) => (
          <SettingsRow
            key={passkey.id}
            icon="face-id"
            title={
              <>
                {passkey.label ?? "Passkey"}
                {passkey.current ?
                  <StatusPill tone="info">This device</StatusPill> :
                  null}
              </>
            }
            description={passkeyDescription(passkey, timeZone)}
          >
            {passkey.status === "active" && owners > 1 ?
              (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-loss"
                  aria-label={`Remove ${passkey.label ?? "this passkey"}`}
                  onClick={() => {
                    setSent(undefined)
                    setChange({ action: "remove", passkey })
                  }}
                >
                  Remove
                </Button>
              ) :
              null}
          </SettingsRow>
        ))}

      <SignedChangeDialog
        open={change !== undefined}
        onClose={() => setChange(undefined)}
        send={send}
        landing={change === undefined ? undefined : landingOf(sent, change, list)}
        words={change?.action === "remove" ?
          {
            danger: true,
            title: `Remove ${change.passkey.label ?? "this passkey"}?`,
            description: change.passkey.current ?
              "This device signs in with it. It can no longer sign in or approve anything, and every device " +
              "signed in with it is signed out, this one too: you'll sign in again with another passkey." :
              "It can no longer sign in or approve anything, and devices signed in with it are signed out.",
            action: "Remove with Face ID",
            pending: "Removing the passkey",
            done: "The passkey is removed",
            doneDescription: "It no longer signs for your account.",
            failed: "The passkey wasn't removed"
          } :
          {
            title: "Add a passkey",
            keep: "Not now",
            description: "Make it on this device, your phone or a hardware key, then approve it with Face ID.",
            action: "Add with Face ID",
            pending: "Adding the passkey",
            done: "The passkey is added",
            doneDescription: "It signs in and approves like your other passkeys.",
            failed: "The passkey wasn't added"
          }}
      />
    </SettingsSection>
  )
}
