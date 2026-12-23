import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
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
              { label: "Linked", render: () => <TelegramCard state="linked" /> },
              { label: "Loading", render: () => <TelegramCard state="loading" /> },
              { label: "Fails", render: () => <TelegramCard state="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Link Telegram sits beside the title"
          copy={["The code works once, for 10 minutes.", "Linking and unlinking are security notifications."]}
        />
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
              { label: "On", render: () => <PushCard state="on" /> },
              { label: "Off", render: () => <PushCard state="off" /> },
              { label: "Blocked", render: () => <PushCard state="blocked" /> },
              { label: "Unsupported", render: () => <PushCard state="unsupported" /> },
              { label: "Not set up", render: () => <PushCard state="unavailable" /> },
              { label: "Failed", render: () => <PushCard state="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote when="This device's switch sits beside the title" copy={["Say why it can't change."]} />
      </KitSection>

      <KitSection
        name="Quiet hours"
        purpose="Push and Telegram wait; security never does."
        source="@bluechip/ui/components/fields/time-field"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "On", render: () => <QuietHoursCard /> },
              { label: "Off", render: () => <QuietHoursCard initiallyOn={false} /> }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Notification rules"
        purpose="A switch per kind and channel, and which kinds wait for the daily digest."
        source="@bluechip/ui/components/switch"
        usedIn={["notifications"]}
      >
        <InContext frame="card" className="grid gap-[18px]">
          <StateSwitch
            states={[
              { label: "Trades and agents", render: () => <KindRules groups={["trades", "agents"]} /> },
              { label: "Security", render: () => <KindRules groups={["security"]} /> },
              { label: "Daily digest", render: () => <KindRules groups={["digest"]} /> },
              {
                label: "Loading",
                render: () => (
                  <div className="grid gap-[18px]">
                    <SkeletonBlock className="h-[161px] rounded-lg" />
                    <SkeletonBlock className="h-[458px] rounded-lg" />
                  </div>
                )
              },
              {
                label: "Failed",
                render: () => <LoadProblem what="your notification settings" onRetry={() => undefined} variant="card" />
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Built from the kinds' catalog"
          props={[
            ["Security", "Locked on everywhere: the card says so and lists nothing."],
            ["Daily digest", "Where the digest goes, then a switch for each kind that may wait for it."]
          ]}
        />
      </KitSection>
    </KitPage>
  )
}
