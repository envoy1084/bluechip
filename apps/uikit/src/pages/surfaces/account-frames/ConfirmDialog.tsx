// The web app's confirm dialog (`ConfirmDialog` in `apps/web/src/components/`): what it does, Keep, then the action
// (a red button, or Face ID through `PasskeyButton`), on `@bluechip/ui`'s `AlertDialog`.
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@bluechip/ui/components/alert-dialog"
import type { IconName } from "@bluechip/ui/icons/icon"
import type { ReactElement, ReactNode } from "react"

export type ConfirmAction =
  | { readonly _tag: "danger"; readonly label: string }
  | { readonly _tag: "faceId"; readonly label: string; readonly onAuthenticate: () => Promise<void> }

/** Asks before something that can't be undone, or before a change signed with Face ID. */
export function ConfirmDialog(
  { trigger, triggerLabel, icon = "trash", danger = true, title, consequence, keepLabel = "Keep it", action }: {
    readonly trigger: ReactElement
    readonly triggerLabel: ReactNode
    readonly icon?: IconName
    readonly danger?: boolean
    readonly title: ReactNode
    readonly consequence: ReactNode
    readonly keepLabel?: string
    readonly action: ConfirmAction
  }
) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={trigger}>{triggerLabel}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogIcon
          name={icon}
          {...(danger ? {} : { className: "bg-blue-50 text-blue shadow-[inset_0_0_0_1px_var(--color-info-line)]" })}
        />
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{consequence}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-nowrap items-start max-[480px]:*:flex-none">
          <AlertDialogCancel className="shrink-0">{keepLabel}</AlertDialogCancel>
          {action._tag === "danger" ?
            <AlertDialogAction className="min-w-0 flex-1">{action.label}</AlertDialogAction> :
            (
              <PasskeyButton className="min-w-0 flex-1" doneLabel="Sent" onAuthenticate={action.onAuthenticate}>
                {action.label}
              </PasskeyButton>
            )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
