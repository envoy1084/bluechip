import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { meAtom } from "../../../atoms/account.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { BackToSettings } from "../../../components/layout/BackToSettings.tsx"
import { notificationSettingsAtom } from "../atoms/notifications.ts"
import { KindRules } from "../components/settings/KindRules.tsx"
import { PushCard } from "../components/settings/PushCard.tsx"
import { QuietHoursCard } from "../components/settings/QuietHoursCard.tsx"
import { TelegramCard } from "../components/settings/TelegramCard.tsx"

/** Where each kind of notification goes (the app, push, Telegram), quiet hours, this device's push and Telegram. */
export function NotificationSettingsScreen() {
  const settings = useAtomValue(notificationSettingsAtom)
  const refresh = useAtomRefresh(notificationSettingsAtom)
  const me = useAtomValue(meAtom)

  return (
    <AppPage
      title="Notifications"
      actions={<BackToSettings />}
    >
      <TelegramCard />
      <PushCard />
      {AsyncResult.isSuccess(settings) ?
        (
          <>
            <QuietHoursCard
              quietHours={settings.value.quietHours}
              timeZone={AsyncResult.isSuccess(me) ? me.value.user.timeZone : null}
            />
            <KindRules rules={settings.value.rules} />
          </>
        ) :
        AsyncResult.isFailure(settings) ?
        <LoadProblem what="your notification settings" onRetry={refresh} variant="card" /> :
        (
          // Quiet hours and the first group of kinds, about their size, while the settings are read.
          <>
            <SkeletonBlock className="h-[161px] rounded-lg" />
            <SkeletonBlock className="h-[458px] rounded-lg" />
          </>
        )}
    </AppPage>
  )
}
