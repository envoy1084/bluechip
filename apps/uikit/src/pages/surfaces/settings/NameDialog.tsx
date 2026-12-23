// Your name under bchip.eth, from Settings' account (`features/names/components/NameDialog.tsx`, `ProfileRows.tsx`,
// `components/NameClaimForm.tsx`, `SettingNameOnBase.tsx`): claim one, or change, remove and share it. Every name,
// address and date is an example; claiming always finds the name available.
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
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
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Switch } from "@bluechip/ui/components/switch"
import { Textarea } from "@bluechip/ui/components/textarea"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow } from "@bluechip/ui/layout/settings-section"
import { type ReactNode, useState } from "react"
import { faceId } from "../account-frames/faceId.ts"

const ADDRESS = "0x7a3F9c2E41b8D06f5A1e9C3b27D84f0E6c5AB9d4"

export type NameDialogState = "claim" | "mine" | "locked" | "settingOnBase" | "unavailable" | "loading" | "failed"

/** Picking a name: its preview as typed, the field, then the claim beside `secondary`. */
function NameClaimForm(
  { initial, submitLabel, secondary, onClaimed }: Readonly<{
    initial: string
    submitLabel: string
    secondary: ReactNode
    onClaimed: (handle: string) => void
  }>
) {
  const [typed, setTyped] = useState(initial)
  const handle = typed.trim().toLowerCase()
  const status = handle === "" ? "idle" : handle.length < 3 ? "refused" : "available"

  return (
    <form
      className="grid w-full gap-3.5 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        if (status === "available") onClaimed(handle)
      }}
    >
      <NamePreview seed={ADDRESS} handle={handle} parent="bchip.eth" address={ADDRESS} />
      <NameField
        value={typed}
        onValueChange={setTyped}
        status={status}
        message={status === "available" ?
          "It's available." :
          status === "refused" ?
          "Use at least 3 characters." :
          undefined}
        suggestions={status === "idle" ? ["maya-k", "mayainvests"] : []}
        suffix=".bchip.eth"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {secondary}
        <Button type="submit" disabled={status !== "available"}>{submitLabel}</Button>
      </div>
    </form>
  )
}

/** A name just claimed while it's set on Base: the preview, and the Face ID it waits for. */
function SettingNameOnBase({ handle }: Readonly<{ handle: string }>) {
  return (
    <div aria-busy className="grid gap-4">
      <NamePreview seed={ADDRESS} handle={handle} parent="bchip.eth" address={ADDRESS} />
      <p className="text-body-sm text-g-600">It's yours. Confirm with Face ID to show it on Base.</p>
      <Button size="lg" className="w-full" loading disabled>
        <Icon name="face-id" size={16} />Waiting for Face ID
      </Button>
    </div>
  )
}

/** Your public profile under your name: the switch, then while it's public, its link, your bio and your holdings. */
function ProfileRows({ handle }: Readonly<{ handle: string }>) {
  const [on, setOn] = useState(false)
  const [saved, setSaved] = useState("")
  const [bio, setBio] = useState("")
  const [holds, setHolds] = useState(true)

  return (
    <>
      <SettingsRow
        title="Public profile"
        description={on ?
          (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              Anyone with the link can see it.
              <a href="#your-name" className="font-medium text-blue hover:underline">View it</a>
            </span>
          ) :
          "A page at your name to share. Never your money."}
      >
        <span className="flex items-center gap-2">
          {on ? <CopyButton text={`https://bluechip.markets/u/${handle}`} what="the link to your profile" /> : null}
          <Switch checked={on} aria-label="Public profile" onCheckedChange={setOn} />
        </span>
      </SettingsRow>
      {on ?
        (
          <>
            <div className="grid gap-2 py-4">
              <span className="text-label font-medium text-ink">Bio</span>
              <Textarea
                aria-label="Bio"
                value={bio}
                limit={160}
                placeholder="A line about how you invest"
                onChange={(event) => setBio(event.target.value)}
              />
              {bio.trim() === saved ? null : (
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => setSaved(bio.trim())}>
                    <Icon name="check" size={14} />Save bio
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setBio(saved)}>Cancel</Button>
                </span>
              )}
            </div>
            <SettingsRow title="Show what you hold" description="In whole percents, never dollars.">
              <Switch checked={holds} aria-label="Show what you hold" onCheckedChange={setHolds} />
            </SettingsRow>
          </>
        ) :
        null}
    </>
  )
}

/** Your name, once you have one: change it (once every 30 days), remove it after asking in place, and your profile. */
function Manage({ handle, locked, onChange }: Readonly<{ handle: string; locked: boolean; onChange: () => void }>) {
  const [confirming, setConfirming] = useState(false)
  const [removed, setRemoved] = useState(false)

  if (removed) {
    return (
      <NameClaimForm
        initial=""
        submitLabel="Claim"
        secondary={<Button variant="ghost" onClick={() => setRemoved(false)}>Cancel</Button>}
        onClaimed={() => setRemoved(false)}
      />
    )
  }

  return (
    <>
      <NamePreview seed={ADDRESS} handle={handle} parent="bchip.eth" address={ADDRESS} />
      {confirming ?
        (
          <div
            role="alertdialog"
            aria-labelledby="release-title"
            className="grid animate-slide-up gap-3 rounded-lg bg-loss-wash p-4 shadow-[inset_0_0_0_1px_var(--color-loss-line)]"
          >
            <div className="grid gap-0.5">
              <b id="release-title" className="text-label font-semibold wrap-anywhere text-loss">
                Remove {handle}.bchip.eth?
              </b>
              <p className="text-label-sm text-g-700">
                It stops pointing to your account, and anyone can claim it after you.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Keep it</Button>
              <Button variant="danger" size="sm" onClick={() => setRemoved(true)}>Remove</Button>
            </div>
          </div>
        ) :
        (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-label-sm text-g-500">
              {locked ? "You can change it again on Sun 3 Jan." : "You can change it once every 30 days."}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={locked} onClick={onChange}>
                <Icon name="edit" size={14} />Change
              </Button>
              <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>Remove</Button>
            </div>
          </div>
        )}
      <div className="grid divide-y divide-g-100 border-t border-g-100">
        <ProfileRows handle={handle} />
      </div>
    </>
  )
}

/** The dialog's body for where your name stands; a claim or change waits for the Face ID that sets it on Base. */
function Body({ state, onClose }: Readonly<{ state: NameDialogState; onClose: () => void }>) {
  const [handle, setHandle] = useState(state === "claim" ? null : "maya")
  const [changing, setChanging] = useState(false)
  const [settingUp, setSettingUp] = useState<string | null>(state === "settingOnBase" ? "maya" : null)

  const claimed = (next: string) => {
    setSettingUp(next)
    void faceId().then(() => {
      setSettingUp(null)
      setChanging(false)
      setHandle(next)
    })
  }

  if (settingUp !== null) return <SettingNameOnBase handle={settingUp} />
  if (state === "unavailable") {
    return (
      <Alert variant="warning">
        <AlertDescription>Names can't be claimed right now. Try again later.</AlertDescription>
      </Alert>
    )
  }
  if (state === "failed") return <LoadProblem what="your name" onRetry={() => undefined} size="sm" />
  if (state === "loading") return <NameField state="loading" value="" onValueChange={() => undefined} status="idle" />

  if (handle === null || changing) {
    return (
      <NameClaimForm
        initial={changing ? handle ?? "" : "maya"}
        submitLabel={changing ? "Change" : "Claim"}
        secondary={<Button variant="ghost" onClick={changing ? () => setChanging(false) : onClose}>Cancel</Button>}
        onClaimed={claimed}
      />
    )
  }
  return <Manage handle={handle} locked={state === "locked"} onChange={() => setChanging(true)} />
}

/** Your name's dialog, opened from Settings' Address row, in one of its states. */
export function NameDialog({ state }: Readonly<{ state: NameDialogState }>) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button variant="secondary" size="icon" aria-label="Your name" onClick={() => setOpen(true)}>
        <Icon name="user" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Your name</DialogTitle>
            <DialogDescription>People can send to it instead of your address.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid content-start gap-4">
            <Body key={state} state={state} onClose={() => setOpen(false)} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** The profile switch while it's read: the row as it will stand, its switch in shimmer. */
export function ProfileRowLoading() {
  return (
    <SettingsRow title="Public profile" description="A page at your name to share. Never your money.">
      <SkeletonBlock className="h-[22px] w-[38px] rounded-full" />
    </SettingsRow>
  )
}
