// A change signed with Face ID in a confirm dialog (`components/SignedChangeDialog.tsx` in the web): what it does,
// Keep and the Face ID button, then the Outcome while Base takes it and once it did, or didn't. Face ID is simulated.
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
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
import type { IconName } from "@bluechip/ui/icons/icon"
import { type ReactElement, type ReactNode, useState } from "react"
import { faceId, faceIdCancelled } from "../account-frames/faceId.ts"

/** The words of each step of a change: asking, on its way, through, and not through. */
export interface ChangeWords {
  readonly title: string
  readonly description: ReactNode
  readonly action: string
  readonly pending: string
  readonly done: string
  readonly doneDescription: string
  readonly failed: string
  readonly icon?: IconName
  readonly keep?: string
  readonly danger?: boolean
}

/**
 * Opened by `trigger`, or controlled with `open`. `ends` says how the kit's change lands; `cancels` closes Face ID,
 * which leaves the dialog with a quiet note (and, with `leftBehind`, what the new passkey left on the device).
 */
export function SignedChangeDialog(
  { trigger, triggerLabel, open, onClose, words, ends = "landed", cancels = false, leftBehind = false }: Readonly<{
    trigger?: ReactElement
    triggerLabel?: ReactNode
    open?: boolean
    onClose?: () => void
    words: ChangeWords
    ends?: "landed" | "failed"
    cancels?: boolean
    leftBehind?: boolean
  }>
) {
  const [landing, setLanding] = useState<"asking" | "pending" | "landed" | "failed">("asking")
  const [cancelled, setCancelled] = useState(false)
  const danger = words.danger === true

  const close = () => {
    setLanding("asking")
    setCancelled(false)
    onClose?.()
  }

  const send = async () => {
    setCancelled(false)
    try {
      await (cancels ? faceIdCancelled() : faceId())
    } catch (error) {
      setCancelled(true)
      throw error
    }
    setLanding("pending")
    setTimeout(() => setLanding(ends), 1800)
  }

  return (
    <AlertDialog
      {...(open === undefined ? {} : { open })}
      onOpenChange={(next) => next || close()}
    >
      {trigger === undefined ? null : <AlertDialogTrigger render={trigger}>{triggerLabel}</AlertDialogTrigger>}
      <AlertDialogContent>
        {landing === "asking" ?
          (
            <>
              <AlertDialogIcon
                name={words.icon ?? (danger ? "trash" : "face-id")}
                {...(danger
                  ? {}
                  : { className: "bg-blue-50 text-blue shadow-[inset_0_0_0_1px_var(--color-info-line)]" })}
              />
              <AlertDialogHeader>
                <AlertDialogTitle>{words.title}</AlertDialogTitle>
                <AlertDialogDescription render={<div />}>{words.description}</AlertDialogDescription>
              </AlertDialogHeader>
              {cancelled ?
                (
                  <output className="block text-label text-g-600">
                    You cancelled Face ID. Nothing changed.
                    {leftBehind ?
                      " The new passkey signs for nothing, so your device was asked to forget it. If it still lists it, delete it." :
                      ""}
                  </output>
                ) :
                null}
              <AlertDialogFooter className="flex-nowrap items-start max-[480px]:*:flex-none">
                <AlertDialogCancel className="shrink-0">{words.keep ?? "Keep it"}</AlertDialogCancel>
                <PasskeyButton
                  className="min-w-0 flex-1"
                  doneLabel="Sent"
                  errorMessage={null}
                  onAuthenticate={send}
                >
                  {words.action}
                </PasskeyButton>
              </AlertDialogFooter>
            </>
          ) :
          (
            <Outcome
              tone={landing === "landed" ? "success" : landing === "failed" ? "failure" : "pending"}
              size="card"
              title={landing === "landed" ? words.done : landing === "failed" ? words.failed : words.pending}
              description={landing === "landed" ?
                words.doneDescription :
                landing === "failed" ?
                "Base turned it down, so nothing changed." :
                "Base takes it in a few seconds."}
              actions={landing === "pending" ? undefined : <Button variant="secondary" onClick={close}>Done</Button>}
            />
          )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
