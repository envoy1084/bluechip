import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { NotificationBell, NotificationCenter, NotificationRow } from "./notifications/Bell.tsx"
import { DAYS } from "./notifications/examples.ts"
import { ScreenSection } from "./notifications/Screen.tsx"
import { KindRules, PushCard, QuietHoursCard, TelegramCard } from "./notifications/SettingsCards.tsx"

const [RECOVERY, APPROVAL, DONE] = [DAYS[0]!.notifications[2]!, DAYS[0]!.notifications[0]!, DAYS[0]!.notifications[3]!]

export function NotificationsPage() {
  return (
    <KitPage
      title="Notifications"
      intro="The bell, its center and the notification settings page, as the web app's notifications feature lays them out. Every name, time and amount is an example."
    >
      <ScreenSection />

      <KitSection
        name="Notification bell"
        purpose="The bell in every page's top bar, with how many you haven't read. Its panel opens under it."
        source="@bluechip/ui/components/popover"
        usedIn={["notifications"]}
      >
        <InContext frame="card" className="flex justify-end gap-2">
          <StateSwitch
            states={[
              { label: "Unread", render: () => <NotificationBell count={3} /> },
              { label: "All read", render: () => <NotificationBell count={0} /> },
              { label: "Over 99", render: () => <NotificationBell count={124} /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Once, in the top bar beside the approvals bell, on every signed-in page."
          props={[["aria-label", "Notifications, 3 unread: the count in words, for screen readers."]]}
        />
      </KitSection>

      <KitSection
        name="Notification center"
        purpose="The bell's panel: the latest, today's then earlier, unread ones marked; Mark all read, and the way to notification settings. Opening one reads it and goes to its page; an approval opens the approvals sheet where you are."
        source="@bluechip/ui/components/popover"
        usedIn={["notifications"]}
      >
        <InContext frame="sheet" className="overflow-hidden p-0">
          <StateSwitch
            states={[
              { label: "Unread", render: () => <NotificationCenter state="list" /> },
              { label: "All caught up", render: () => <NotificationCenter state="caughtUp" /> },
              { label: "Nothing yet", render: () => <NotificationCenter state="nothing" /> },
              { label: "Loading", render: () => <NotificationCenter state="loading" /> },
              { label: "Didn't load", render: () => <NotificationCenter state="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Only in the bell's popover, 400 px wide. Features never send messages themselves: they write an event, and the notifications consumer makes the notification."
          copy={["Times read as people say them: Just now, 12 min ago, 09:40, Yesterday, 18:20, Tue 24 Nov, 09:00."]}
        />
      </KitSection>

      <KitSection
        name="Notification row"
        purpose="One notification: an icon for what it's about (red for account safety), its title, sentence and time, unread ones tinted with a dot, then what it still lets you do right here."
        source="@bluechip/ui/components/button"
        usedIn={["notifications"]}
      >
        <InContext frame="sheet" className="p-1.5">
          <StateSwitch
            states={[
              {
                label: "Approval",
                render: () => (
                  <ul>
                    <NotificationRow notification={APPROVAL} />
                  </ul>
                )
              },
              {
                label: "Security",
                render: () => (
                  <ul>
                    <NotificationRow notification={RECOVERY} />
                  </ul>
                )
              },
              {
                label: "Read",
                render: () => (
                  <ul>
                    <NotificationRow notification={DONE} />
                  </ul>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="In the center's list. Its actions come from the kind (Review, Pause all agents, Cancel recovery) and show only while they're still worth doing; pausing and cancelling need no Face ID, since they only take power away."
          copy={["A done action stays to say so: Every agent is paused, Recovery cancelled."]}
        />
      </KitSection>

      <KitSection
        name="Telegram card"
        purpose="The linked Telegram chats, each to unlink, and linking one with a one-time code sent to bluechip's bot. Linking and unlinking are security notifications on every channel."
        source="@bluechip/ui/components/button"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Not linked", render: () => <TelegramCard state="unlinked" /> },
              { label: "Code", render: () => <TelegramCard state="code" /> },
              { label: "Linked", render: () => <TelegramCard state="linked" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="At the top of notification settings. The code's panel ends by itself once the chat links."
          copy={["Say where nothing happens: Nothing is signed there."]}
        />
      </KitSection>

      <KitSection
        name="Push card"
        purpose="Push, device by device: this browser's opt-in, and the other devices that opted in, each to remove."
        source="@bluechip/ui/components/switch"
        usedIn={["notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "On", render: () => <PushCard state="on" /> },
              { label: "Off", render: () => <PushCard state="off" /> },
              { label: "Blocked", render: () => <PushCard state="blocked" /> },
              { label: "Unsupported", render: () => <PushCard state="unsupported" /> }
            ]}
          />
        </InContext>
        <UsageNote when="Under the Telegram card. The switch is off and disabled where the browser can't or won't show notifications, and its line says what to do." />
      </KitSection>

      <KitSection
        name="Quiet hours"
        purpose="A window when push and Telegram wait until it ends, in your time zone. Security notifications never wait."
        source="@bluechip/ui/components/time-picker"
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
        <UsageNote when="Turning it on starts from 22:00 to 07:00. A window past midnight carries on into the next day." />
      </KitSection>

      <KitSection
        name="Notification rules"
        purpose="Every kind of notification, section by section, with a switch per channel. In app is always on, a security kind is on everywhere and can't change, and a kind that can wait has Only in the morning digest."
        source="@bluechip/ui/components/switch"
        usedIn={["notifications"]}
      >
        <InContext frame="card" className="grid gap-[18px]">
          <KindRules only={2} />
        </InContext>
        <UsageNote
          when="The settings page is built from the domain's catalog of kinds: a new kind needs nothing here."
          props={[["switch", "Each takes a 44 px tap around it; on a phone each column is named over its switch."]]}
        />
      </KitSection>
    </KitPage>
  )
}
