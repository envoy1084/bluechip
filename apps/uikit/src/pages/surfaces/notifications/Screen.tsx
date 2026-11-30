// The notification settings page as `NotificationSettingsScreen` lays it out, and the center as the bell opens it.
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AppScreen } from "../account-frames/AppScreen.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { NotificationBell, NotificationCenter } from "./Bell.tsx"
import { KindRules, PushCard, QuietHoursCard, TelegramCard } from "./SettingsCards.tsx"

function SettingsScreen() {
  return (
    <AppScreen
      title="Notifications"
      actions={
        <>
          <ButtonLink variant="ghost" size="sm" render={<ExampleLink />}>
            <Icon name="arrow-left" size={14} />Settings
          </ButtonLink>
          <NotificationBell />
        </>
      }
    >
      <TelegramCard state="linked" />
      <PushCard state="on" />
      <QuietHoursCard />
      <KindRules />
    </AppScreen>
  )
}

/** The bell's panel open over a page, as it sits under the top bar. */
function CenterOverPage() {
  return (
    <AppScreen title="Home" actions={<NotificationBell />}>
      <div className="ml-auto w-full max-w-[400px] overflow-hidden rounded-xl bg-white shadow-e3">
        <NotificationCenter state="list" />
      </div>
    </AppScreen>
  )
}

export function ScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Notification settings: Telegram, push on this device and the others, quiet hours, then every kind of notification by section with a switch per channel. The center is the bell's panel in every top bar."
      source="@bluechip/ui/components/switch"
      usedIn={["notifications", "settings"]}
    >
      <StateSwitch
        label="Notifications"
        states={[
          {
            label: "Settings page",
            render: () => (
              <InContext frame="page">
                <SettingsScreen />
              </InContext>
            )
          },
          {
            label: "Center",
            render: () => (
              <InContext frame="page">
                <CenterOverPage />
              </InContext>
            )
          },
          {
            label: "Phone",
            render: () => (
              <InContext frame="phone" className="overflow-hidden p-0">
                <SettingsScreen />
              </InContext>
            )
          }
        ]}
      />
    </KitSection>
  )
}
