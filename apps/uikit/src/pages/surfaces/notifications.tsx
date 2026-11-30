import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { type CenterState, NotificationBell, NotificationCenter } from "./notifications/Bell.tsx"
import { KindRules, PushCard, QuietHoursCard, TelegramCard } from "./notifications/SettingsCards.tsx"

const CENTER_STATES: ReadonlyArray<readonly [string, CenterState]> = [
  ["Unread", "list"],
  ["Read", "caughtUp"],
  ["Empty", "nothing"],
  ["Loading", "loading"],
  ["Failed", "failed"]
]

export function NotificationsPage() {
  return (
    <KitPage title="Notifications" intro="The bell, its center, and where notifications go.">
      <KitSection
        name="Notification center"
        purpose="The bell's panel. Opening one reads it."
        source="@bluechip/ui/components/popover"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={CENTER_STATES.map(([label, state]) => ({
              label,
              render: () => (
                <div className="grid justify-items-end gap-2">
                  <NotificationBell count={state === "list" ? 3 : 0} state={state} />
                  <div className="w-full max-w-[400px] overflow-hidden rounded-xl bg-white shadow-e3">
                    <NotificationCenter state={state} />
                  </div>
                </div>
              )
            }))}
          />
        </InContext>
        <UsageNote
          when="Once, in every top bar"
          copy={[
            "Times as people say them: Just now, 12 min ago, Yesterday, 18:20.",
            "A done action says so: Every agent is paused."
          ]}
        />
      </KitSection>

      <KitSection
        name="Telegram card"
        purpose="Link a Telegram chat with a one-time code."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Not linked", render: () => <TelegramCard state="unlinked" /> },
              { label: "Linked", render: () => <TelegramCard state="linked" /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Push card"
        purpose="Push, device by device."
        source="@bluechip/ui/components/switch"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Allowed", render: () => <PushCard state="on" /> },
              { label: "Blocked", render: () => <PushCard state="blocked" /> },
              { label: "Unsupported", render: () => <PushCard state="unsupported" /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Quiet hours"
        purpose="Push and Telegram wait; security never does."
        source="@bluechip/ui/components/time-picker"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <QuietHoursCard />
        </InContext>
      </KitSection>

      <KitSection
        name="Notification rules"
        purpose="A switch per kind and channel."
        source="@bluechip/ui/components/switch"
        usedIn={["notifications"]}
      >
        <InContext frame="card" className="grid gap-[18px]">
          <KindRules only={2} />
        </InContext>
        <UsageNote
          when="Built from the kinds' catalog"
          props={[["locked", "A security kind: on everywhere, can't change."], [
            "digest",
            "A kind that can wait: Only in the morning digest."
          ]]}
        />
      </KitSection>
    </KitPage>
  )
}
