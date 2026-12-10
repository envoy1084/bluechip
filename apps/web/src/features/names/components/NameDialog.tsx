import { accountArtSeed } from "@bluechip/domain/art/Art"
import { Unavailable } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { type AccountName, NAME_PARENT } from "@bluechip/domain/names/Name"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { NameField } from "@bluechip/ui/bluechip/name-field"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { myNameAtom, nameSuggestionsAtom, primaryNameAtom, releaseNameAtom } from "../../../atoms/names.ts"
import { NameClaimForm } from "../../../components/NameClaimForm.tsx"
import { SettingNameOnBase } from "../../../components/SettingNameOnBase.tsx"
import { useShowNameOnBase } from "../../../hooks/useShowNameOnBase.ts"
import { accountReactivityKey } from "../../../lib/api/client.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { changeAgainText, NAMES_UNAVAILABLE, RELEASE_CONSEQUENCE, releaseTitle } from "../../../lib/nameWords.ts"
import { ProfileRows } from "./ProfileRows.tsx"

/**
 * Your name under bchip.eth, from Settings' account: without one, claim it as at sign-up; with one, change it (once
 * every 30 days) or release it, and your public profile. A name claimed or changed is always set on Base, with the
 * Face ID Claim or Change starts.
 */
export function NameDialog(
  { address, open, onOpenChange }: Readonly<{ address: string; open: boolean; onOpenChange: (open: boolean) => void }>
) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your name</DialogTitle>
          <DialogDescription>People can send to it instead of your address.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid content-start gap-4">
          <Body address={address} onClose={() => onOpenChange(false)} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

function Body({ address, onClose }: Readonly<{ address: string; onClose: () => void }>) {
  const mine = useAtomValue(myNameAtom)
  const refresh = useAtomRefresh(myNameAtom)
  const primary = useAtomValue(primaryNameAtom)
  const { show } = useShowNameOnBase()
  // A name claimed or changed, while it's set on Base: the dialog holds here until Face ID is done, rather than
  // switching to the name (which the claim refetches) before the prompt.
  const [settingUp, setSettingUp] = useState<AccountName | null>(null)
  const offered = !(AsyncResult.isSuccess(primary) && primary.value.status === "notOffered")
  const setOnBase = async (name: AccountName) => {
    if (!offered) return
    setSettingUp(name)
    await show().finally(() => setSettingUp(null))
  }

  if (settingUp !== null) return <SettingNameOnBase name={settingUp} address={address} />

  if (AsyncResult.isFailure(mine)) {
    return Option.getOrUndefined(Cause.findErrorOption(mine.cause)) instanceof Unavailable ?
      (
        <Alert variant="warning">
          <AlertDescription>{NAMES_UNAVAILABLE}</AlertDescription>
        </Alert>
      ) :
      <LoadProblem what="your name" onRetry={refresh} size="sm" />
  }
  if (!AsyncResult.isSuccess(mine)) {
    return <NameField state="loading" value="" onValueChange={() => undefined} status="idle" />
  }
  return mine.value === null ?
    <Claim address={address} onClose={onClose} setOnBase={setOnBase} /> :
    <Manage key={mine.value.name} name={mine.value} address={address} setOnBase={setOnBase} />
}

/** Sets a name just claimed or changed on Base, where the network offers it, with the Face ID the same tap starts. */
type SetOnBase = (name: AccountName) => Promise<void>

function Claim(
  { address, onClose, setOnBase }: Readonly<{ address: string; onClose: () => void; setOnBase: SetOnBase }>
) {
  const suggestions = useAtomValue(nameSuggestionsAtom)
  const handles = AsyncResult.isSuccess(suggestions) ? suggestions.value.handles : []

  return (
    <NameClaimForm
      initial={handles[0] ?? ""}
      suggestions={handles.slice(1)}
      submitLabel="Claim"
      preview={{ address }}
      secondary={<Button variant="ghost" onClick={onClose}>Cancel</Button>}
      onClaimed={setOnBase}
    />
  )
}

function Manage(
  { name, address, setOnBase }: Readonly<{ name: AccountName; address: string; setOnBase: SetOnBase }>
) {
  const release = useAtomSet(releaseNameAtom, { mode: "promise" })
  const [changing, setChanging] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [failed, setFailed] = useState(false)

  if (changing) {
    return (
      <NameClaimForm
        current={name.handle}
        initial={name.handle}
        submitLabel="Change"
        preview={{ address }}
        secondary={<Button variant="ghost" onClick={() => setChanging(false)}>Cancel</Button>}
        onClaimed={setOnBase}
      />
    )
  }

  const releaseIt = async () => {
    setReleasing(true)
    setFailed(false)
    await release({
      payload: { requestId: RequestId.make(crypto.randomUUID()) },
      reactivityKeys: [accountReactivityKey]
    }).catch(() => setFailed(true)).finally(() => {
      setReleasing(false)
      setConfirming(false)
    })
  }

  return (
    <>
      <NamePreview seed={accountArtSeed(address)} handle={name.handle} parent={NAME_PARENT} address={address} />
      {confirming ?
        (
          // Removing asks again in place: what it means, then Keep it or Remove.
          <div
            role="alertdialog"
            aria-labelledby="release-title"
            className="grid animate-slide-up gap-3 rounded-lg bg-loss-wash p-4 shadow-[inset_0_0_0_1px_var(--color-loss-line)]"
          >
            <div className="grid gap-0.5">
              <b id="release-title" className="text-label font-semibold wrap-anywhere text-loss">
                {releaseTitle(name.name)}
              </b>
              <p className="text-label-sm text-g-700">{RELEASE_CONSEQUENCE}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" disabled={releasing} onClick={() => setConfirming(false)}>
                Keep it
              </Button>
              <Button variant="danger" size="sm" loading={releasing} onClick={() => void releaseIt()}>
                Remove
              </Button>
            </div>
          </div>
        ) :
        (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-label-sm text-g-500">
              {failed ?
                "We couldn't remove your name. Try again." :
                name.nextChangeAt === null ?
                "You can change it once every 30 days." :
                changeAgainText(name.nextChangeAt, localTimeZone())}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={name.nextChangeAt !== null}
                onClick={() => setChanging(true)}
              >
                <Icon name="edit" size={14} />Change
              </Button>
              <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>Remove</Button>
            </div>
          </div>
        )}
      <div className="grid divide-y divide-g-100 border-t border-g-100">
        <ProfileRows handle={name.handle} />
      </div>
    </>
  )
}
