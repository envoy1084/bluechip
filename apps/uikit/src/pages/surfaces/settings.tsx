import { SwitchBanner, type SwitchedPart } from "@bluechip/ui/bluechip/switch-banner"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { DangerZone, ExportForm, ExportsList } from "./settings/AccountCards.tsx"
import { AccountSection, LeadsOn } from "./settings/AccountSection.tsx"
import { AuditLog } from "./settings/AuditLog.tsx"
import { NameSections } from "./settings/NameSections.tsx"
import { PlanOptions } from "./settings/PlanOptions.tsx"
import { GasSection, PlanAndUsage } from "./settings/PlanUsage.tsx"
import { ProfileSections } from "./settings/ProfileSections.tsx"
import { DevicesCard, PasskeysCard, RecoveryCard } from "./settings/SecurityCards.tsx"

const BANNERS: ReadonlyArray<readonly [label: string, part: SwitchedPart, reason?: string]> = [
  ["One stock", "stocks", "Nvidia's price feed is late."],
  ["Trading", "trading"],
  ["Sponsored gas", "sponsorship"],
  ["Assistant", "assistant"],
  ["Slow to send", "bundler"]
]

export function SettingsPage() {
  return (
    <KitPage
      title="Settings and security"
      intro="Your account, its plan, its owners and everything that happened to it."
    >
      <KitSection
        name="Settings section"
        purpose="A card of settings, or one that leads to a page."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["settings", "security", "notifications"]}
      >
        <InContext frame="card" className="grid gap-[18px]">
          <StateSwitch
            states={[
              { label: "Account", render: () => <AccountSection plan="plus" named={false} paper={false} /> },
              { label: "With a name", render: () => <AccountSection plan="plus" named paper={false} /> },
              { label: "Free, on paper", render: () => <AccountSection plan="free" named={false} paper /> },
              { label: "Leads on", render: () => <LeadsOn /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Every settings page"
          props={[["SettingsRow", "Icon, title and line, with a switch, button or field on the right."]]}
          copy={["The assistant's model shows on Plus and Pro only; test money only on paper."]}
        />
      </KitSection>

      <NameSections />

      <KitSection
        name="Gas mode picker"
        purpose="Who pays gas for your trades, in its card on the plan page."
        source="@bluechip/ui/bluechip/gas-mode-picker"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <GasSection state="ready" /> },
              { label: "Plan limits it", render: () => <GasSection state="limited" /> },
              { label: "Refused", render: () => <GasSection state="refused" /> },
              { label: "Didn't save", render: () => <GasSection state="failed" /> },
              { label: "Loading", render: () => <GasSection state="loading" /> },
              { label: "Didn't load", render: () => <GasSection state="error" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the plan page, once, under your usage"
          props={[
            ["allowed", "The modes the plan and network offer; others show, disabled."],
            ["heading", "Off: its settings card already says what it is."]
          ]}
          copy={["A change that didn't save says nothing changed."]}
        />
      </KitSection>

      <KitSection
        name="Plan options"
        purpose="The three plans side by side, each with its price, its fee per trade and what it includes."
        source="@bluechip/ui/bluechip/plan-option"
        usedIn={["pricing", "landing"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Pricing", render: () => <PlanOptions state="pricing" /> },
              { label: "Loading", render: () => <PlanOptions state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Props"
          props={[
            ["feeRate", "The plan's headline figure: bluechip's fee per trade."],
            ["price", "Dollars for the period shown; the digits roll when it changes. null for Free."],
            ["featured", "The plan the page suggests: Plus."]
          ]}
          copy={["Free signs up; a paid plan goes to your plan page, where it's bought."]}
        />
      </KitSection>

      <KitSection
        name="Plan and usage"
        purpose="Your plan and until when, changing it and paying with Face ID, your payments, and what it counts."
        source="@bluechip/ui/bluechip/plan-card"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Free", render: () => <PlanAndUsage state="free" /> },
              { label: "Plus", render: () => <PlanAndUsage state="plus" /> },
              { label: "Raised for you", render: () => <PlanAndUsage state="raised" /> },
              { label: "Payments didn't load", render: () => <PlanAndUsage state="billingFailed" /> },
              { label: "Loading", render: () => <PlanAndUsage state="loading" /> },
              { label: "Didn't load", render: () => <PlanAndUsage state="error" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the plan page"
          props={[
            ["summary", "The plan in force, until when and what follows."],
            ["note", "What bluechip set for you alone, until when."]
          ]}
          copy={[
            "Change plan: a larger plan starts now, with what's left of yours credited.",
            "Pay shows every figure before Face ID: price, credit, what you pay, from and until.",
            "Not enough cash says so, with Add cash."
          ]}
        />
      </KitSection>

      <KitSection
        name="Security cards"
        purpose="Passkeys, the recovery key and devices, changed with Face ID."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["security"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Passkeys", render: () => <PasskeysCard state="two" /> },
              { label: "One passkey", render: () => <PasskeysCard state="one" /> },
              { label: "Being added", render: () => <PasskeysCard state="adding" /> },
              { label: "Being removed", render: () => <PasskeysCard state="removing" /> },
              { label: "Add cancelled", render: () => <PasskeysCard state="leftBehind" /> },
              { label: "Add refused", render: () => <PasskeysCard state="addFails" /> },
              { label: "Passkeys loading", render: () => <PasskeysCard state="loading" /> },
              { label: "Passkeys didn't load", render: () => <PasskeysCard state="failed" /> },
              { label: "Recovery key", render: () => <RecoveryCard state="ready" /> },
              { label: "No recovery key", render: () => <RecoveryCard state="none" /> },
              { label: "Locking", render: () => <RecoveryCard state="locking" /> },
              { label: "Removing", render: () => <RecoveryCard state="removing" /> },
              { label: "Recovery asked", render: () => <RecoveryCard state="asked" /> },
              { label: "Recovery due", render: () => <RecoveryCard state="due" /> },
              { label: "Recovery cancelled", render: () => <RecoveryCard state="cancelled" /> },
              { label: "Devices", render: () => <DevicesCard state="others" /> },
              { label: "Only this device", render: () => <DevicesCard state="alone" /> },
              { label: "Devices loading", render: () => <DevicesCard state="loading" /> },
              { label: "Devices didn't load", render: () => <DevicesCard state="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the security page"
          copy={[
            "Cancel recovery needs no Face ID: it only takes power away.",
            "Say when it can go through: on Wed 2 Dec, 09:40, in 34 h.",
            "The last passkey has no Remove."
          ]}
        />
      </KitSection>

      <KitSection
        name="Audit log"
        purpose="Everything that happened to your account, by day."
        source="@bluechip/ui/components/table"
        usedIn={["audit"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Entries", render: () => <AuditLog /> },
              { label: "Loading", render: () => <AuditLog state="loading" /> },
              { label: "Nothing yet", render: () => <AuditLog state="empty" /> },
              { label: "Didn't load", render: () => <AuditLog state="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the audit log page"
          copy={[
            "Entries read as what happened: You changed Nimbus's rules with Face ID.",
            "A search with no match says what it looked through."
          ]}
        />
      </KitSection>

      <KitSection
        name="Danger zone"
        purpose="Pause or remove every agent at once."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Agents", render: () => <DangerZone /> },
              { label: "A session bluechip didn't make", render: () => <DangerZone foreign /> },
              { label: "Pause fails", render: () => <DangerZone failing /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Last in settings, with agents"
          copy={["Say what stays: Your stocks and cash stay in your account."]}
        />
      </KitSection>

      <KitSection
        name="Export row"
        purpose="Asking for a file of your history, then each file, building then ready."
        source="@bluechip/ui/bluechip/export-row"
        usedIn={["settings"]}
      >
        <InContext frame="card" className="grid gap-[18px]">
          <StateSwitch
            states={[
              { label: "Ask for one", render: () => <ExportForm /> },
              { label: "Asking fails", render: () => <ExportForm failing /> },
              { label: "Building", render: () => <ExportsList state="building" /> },
              { label: "Ready", render: () => <ExportsList state="ready" /> },
              { label: "Didn't build", render: () => <ExportsList state="failed" /> },
              { label: "Link ran out", render: () => <ExportsList state="ranOut" /> },
              { label: "Loading", render: () => <ExportsList state="loading" /> },
              { label: "None yet", render: () => <ExportsList state="none" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the exports page"
          copy={["Tax year stays in place, off, until realised profit is picked."]}
        />
      </KitSection>

      <KitSection
        name="Switch banner"
        purpose="Something bluechip switched off, and what still works."
        source="@bluechip/ui/bluechip/switch-banner"
        usedIn={["shell"]}
      >
        <StateSwitch
          states={BANNERS.map(([label, part, reason]) => ({
            label,
            render: () => (
              <InContext frame="card">
                <SwitchBanner part={part} stocks={["Nvidia"]} {...(reason === undefined ? {} : { reason })} />
              </InContext>
            )
          }))}
        />
        <UsageNote when="Top of every page, while off" props={[["reason", "Why, when bluechip gave one."]]} />
      </KitSection>
      <ProfileSections />
    </KitPage>
  )
}
