import { Button } from "@bluechip/ui/components/button"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { SettingsRow, SettingsSection } from "./account-frames/AppScreen.tsx"
import { AccountScreen, DangerZone } from "./settings/AccountScreen.tsx"
import { AuditScreen, AuditTable, AuditToolbar } from "./settings/AuditScreen.tsx"
import {
  DevicesCard,
  PasskeysCard,
  RecoveryCard,
  SecurityScreen,
  SignedChangeDialog
} from "./settings/SecurityScreen.tsx"

export function SettingsPage() {
  return (
    <KitPage
      title="Settings and security"
      intro="The settings page, the security page and the audit log, as the web app's settings, security and audit features lay them out. Every name, address and time is an example, and Face ID is simulated."
    >
      <KitSection
        name="Screen"
        purpose="Settings: your account (name, time zone, address, sign out), the cards that lead to security, the audit log, notifications and memory, then the danger zone over every agent. Security holds the passkeys, the recovery key and the devices; the audit log is everything that happened, by day."
        source="@bluechip/ui/components/switch"
        usedIn={["settings", "security", "audit"]}
      >
        <StateSwitch
          label="Settings pages"
          states={[
            {
              label: "Settings",
              render: () => (
                <InContext frame="page">
                  <AccountScreen />
                </InContext>
              )
            },
            {
              label: "No agents",
              render: () => (
                <InContext frame="page">
                  <AccountScreen agents={false} />
                </InContext>
              )
            },
            {
              label: "Security",
              render: () => (
                <InContext frame="page">
                  <SecurityScreen />
                </InContext>
              )
            },
            {
              label: "Recovery asked",
              render: () => (
                <InContext frame="page">
                  <SecurityScreen recovery="asked" />
                </InContext>
              )
            },
            {
              label: "Audit log",
              render: () => (
                <InContext frame="page">
                  <AuditScreen />
                </InContext>
              )
            },
            {
              label: "Audit log empty",
              render: () => (
                <InContext frame="page">
                  <AuditScreen state="nothing" />
                </InContext>
              )
            },
            {
              label: "Phone",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <AccountScreen />
                </InContext>
              )
            }
          ]}
        />
      </KitSection>

      <KitSection
        name="Settings card"
        purpose="A card of settings: its illustration, title and what it's for, an action beside them, then its rows; without rows, a card that leads to a page of its own."
        source="@bluechip/ui/illustrations/illustration"
        usedIn={["settings", "security", "notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "With rows",
                render: () => (
                  <SettingsSection
                    title="Account"
                    description="Your name, time zone and address on Base."
                    illustration="wallet"
                  >
                    <SettingsRow
                      title="Sign out"
                      description="Signs this browser out. Your agents keep working inside their limits."
                    >
                      <Button variant="danger" size="sm">Sign out</Button>
                    </SettingsRow>
                  </SettingsSection>
                )
              },
              {
                label: "Leads on",
                render: () => (
                  <SettingsSection
                    title="Audit log"
                    description="Everything that happened to your account, yours to search and download."
                    illustration="magnifier"
                    action={<Button variant="secondary" size="sm">Open the audit log</Button>}
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Every settings page is a column of these. The web's SettingsSection and SettingsRow (components/layout/) draw them from the base components."
          props={[[
            "SettingsRow",
            "Its icon, title and line, and what it offers on the right: a switch, a button, a field."
          ]]}
        />
      </KitSection>

      <KitSection
        name="Passkeys card"
        purpose="The passkeys that own the account: any one of them signs. Add one (this device, another by its code, or a hardware key) or remove one with Face ID, never the last."
        source="@bluechip/ui/bluechip/status-pill"
        usedIn={["security"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Two passkeys", render: () => <PasskeysCard /> },
              { label: "Only one", render: () => <PasskeysCard single /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="First on the security page. The one this device signs in with says This device."
          copy={["Each line says where it works and when: Synced to your other devices, added 12 Nov 2026."]}
        />
      </KitSection>

      <KitSection
        name="Recovery card"
        purpose="The recovery key: set it up on another device or a hardware key, or remove it, with Face ID. A recovery asked for shows here in red with Cancel recovery, which needs no Face ID."
        source="@bluechip/ui/components/alert"
        usedIn={["security"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <RecoveryCard state="ready" /> },
              { label: "None yet", render: () => <RecoveryCard state="none" /> },
              { label: "Recovery asked", render: () => <RecoveryCard state="asked" /> },
              { label: "Cancelled", render: () => <RecoveryCard state="cancelled" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="The 48-hour delay is onchain: a compromised server can cancel a recovery, never start or speed one. Any signed-in device or Telegram can cancel."
          copy={["Say when it can go through, in your time: on Wed 2 Dec, 09:40, in 34 h."]}
        />
      </KitSection>

      <KitSection
        name="Devices card"
        purpose="Every browser signed in to the account: sign out one you don't know, or every one but this."
        source="@bluechip/ui/components/button"
        usedIn={["security"]}
      >
        <InContext frame="card">
          <DevicesCard />
        </InContext>
        <UsageNote when="Last on the security page. Removing a passkey signs out the devices signed in with it." />
      </KitSection>

      <KitSection
        name="Signed change dialog"
        purpose="A change of the account's owners or recovery signed with Face ID: what it does, Keep and the Face ID button, then where it stands while Base takes it and once it did."
        source="@bluechip/ui/components/alert-dialog"
        usedIn={["security", "settings"]}
      >
        <InContext frame="card" className="flex flex-wrap gap-2">
          <SignedChangeDialog
            trigger={<Button variant="secondary" />}
            triggerLabel="Add a passkey"
            title="Add a passkey"
            keep="Not now"
            description="Make it on this device, your phone or a hardware key, then approve it with Face ID."
            action="Add with Face ID"
            pending="Adding the passkey"
            done="The passkey is added"
            doneDescription="It signs in and approves like your other passkeys."
          />
          <SignedChangeDialog
            trigger={<Button variant="danger" />}
            triggerLabel="Remove your recovery key"
            danger
            title="Remove your recovery key?"
            description="Without it, losing every passkey means losing access to your account. A recovery under way ends too."
            action="Remove with Face ID"
            pending="Removing your recovery key"
            done="Your recovery key is removed"
            doneDescription="It can no longer recover your account."
          />
        </InContext>
        <UsageNote
          when="For adding or removing a passkey, setting up or removing the recovery key, and removing every agent. A cancelled Face ID isn't a problem: the dialog stays, saying nothing was sent."
          props={[["danger", "It takes something away, so its icon and words are red."]]}
          copy={[
            "Pending reads Base takes it in a few seconds; refused reads Base didn't take it, and nothing changed."
          ]}
        />
      </KitSection>

      <KitSection
        name="Danger zone"
        purpose="The kill switch over every agent, once there is one: pause them all at once (no Face ID, it only takes power away), or remove them all with one Face ID."
        source="@bluechip/ui/components/button"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Agents running", render: () => <DangerZone /> },
              { label: "All paused", render: () => <DangerZone paused /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Last on the settings page, only while you have an agent to pause."
          copy={["Say what stays: Nothing is sold; Your stocks and cash stay in your account."]}
        />
      </KitSection>

      <KitSection
        name="Audit table"
        purpose="Everything that happened to the account as a table by day: when, who (you, an agent, the assistant, an automation, bluechip), what happened with its kind's icon, and what it was about. A row opens its record: who, when exactly, its ids to copy, its data."
        source="@bluechip/ui/components/table"
        usedIn={["audit"]}
      >
        <InContext frame="card">
          <AuditTable />
        </InContext>
        <UsageNote
          when="Only on the audit log. Narrow screens keep the sentence and fold who and when under it."
          copy={["Entries read as what happened: You changed Nimbus's policies with Face ID."]}
        />
      </KitSection>

      <KitSection
        name="Audit toolbar"
        purpose="The log's filters: the kind of thing in tabs, then a search through what's loaded, the agent and the days."
        source="@bluechip/ui/components/tabs"
        usedIn={["audit"]}
      >
        <InContext frame="card">
          <AuditToolbar />
        </InContext>
        <UsageNote when="A new filter starts again from its first page; a search only narrows what's loaded. Custom range adds two date fields." />
      </KitSection>
    </KitPage>
  )
}
