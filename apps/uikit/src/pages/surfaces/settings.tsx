import { GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { SecurityLogRow } from "@bluechip/ui/bluechip/security-log-row"
import { SwitchBanner, type SwitchedPart } from "@bluechip/ui/bluechip/switch-banner"
import { Button } from "@bluechip/ui/components/button"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { DangerZone, ExportExample } from "./settings/AccountCards.tsx"
import { AuditLog } from "./settings/AuditLog.tsx"
import {
  EnsNameExample,
  LONG_NAME,
  NameBadgeExample,
  NameFieldExample,
  NameFieldLoading
} from "./settings/NameCards.tsx"
import { PlanOptions } from "./settings/PlanOptions.tsx"
import { PlanAndUsage } from "./settings/PlanUsage.tsx"
import { ProfileSections } from "./settings/ProfileSections.tsx"
import { DevicesCard, PasskeysCard, RecoveryCard, SecurityCardWaiting } from "./settings/SecurityCards.tsx"

// An example account's address, marked as one.
const EXAMPLE_ADDRESS = "0x5e1f0000000000000000000000000000000b1c4f"

const BANNERS: ReadonlyArray<readonly [label: string, part: SwitchedPart, reason?: string]> = [
  ["One stock", "stocks", "Nvidia's price feed is late."],
  ["Trading", "trading"],
  ["Sponsored gas", "sponsorship"],
  ["Assistant", "assistant"],
  ["Slow to send", "bundler"]
]

/** The gas setting, saving for a moment after each change. */
function GasExample(
  { allowed, heading }: {
    readonly allowed?: ReadonlyArray<"sponsoredFirst" | "usdcOnly">
    readonly heading?: boolean
  }
) {
  const [saving, setSaving] = useState(false)
  return (
    <GasModePicker
      defaultValue="sponsoredFirst"
      {...(allowed === undefined ? {} : { allowed })}
      {...(heading === undefined ? {} : { heading })}
      budget={{ used: 1.84, limit: 2, resetsAt: "1 December" }}
      disabled={saving}
      onValueChange={() => {
        setSaving(true)
        setTimeout(() => setSaving(false), 600)
      }}
    />
  )
}

export function SettingsPage() {
  return (
    <KitPage title="Settings and security" intro="Your account, its owners and everything that happened to it.">
      <KitSection
        name="Settings section"
        purpose="A card of settings, or one that leads to a page."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["settings", "security", "notifications"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "With rows",
                render: () => (
                  <SettingsSection title="Account" description="Your name and address on Base." illustration="wallet">
                    <SettingsRow title="Sign out" description="Your agents keep working inside their limits.">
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
                    description="Everything that happened to your account."
                    illustration="magnifier"
                    action={<Button variant="secondary" size="sm">Open the audit log</Button>}
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Every settings page"
          props={[["SettingsRow", "Icon, title and line, with a switch, button or field on the right."]]}
        />
      </KitSection>

      <KitSection
        name="Name field"
        purpose="A name under bchip.eth, checked as you type, with suggestions to pick."
        source="@bluechip/ui/bluechip/name-field"
        usedIn={["welcome", "settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Taken, with suggestions",
                render: () => <NameFieldExample status="taken" suggestions={["alice-c", "alice7"]} />
              },
              { label: "Nothing typed", render: () => <NameFieldExample status="idle" initial="" /> },
              { label: "Checking", render: () => <NameFieldExample status="checking" /> },
              { label: "Available", render: () => <NameFieldExample status="available" /> },
              { label: "Taken", render: () => <NameFieldExample status="taken" /> },
              { label: "Refused", render: () => <NameFieldExample status="refused" initial="nvidia" /> },
              { label: "Loading", render: () => <NameFieldLoading /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Sign-up's Pick your name, and Your name in settings"
          props={[
            ["status", "Where the handle stands; the screen checks it and passes the words in message."],
            [
              "suggestions",
              "Free handles from the display name, one tap each; only while nothing is typed or the name can't be had."
            ]
          ]}
          copy={[
            "Say what it means: It's available. Someone has this name. Try another. The name itself is in the field."
          ]}
        />
      </KitSection>

      <KitSection
        name="Name preview"
        purpose="What a name will look like before it's claimed: the account's header and butterfly, the name as typed, and the address it points to."
        source="@bluechip/ui/bluechip/name-preview"
        usedIn={["welcome"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Typed",
                render: () => (
                  <NamePreview seed={EXAMPLE_ADDRESS} handle="jordan" parent="bchip.eth" address={EXAMPLE_ADDRESS} />
                )
              },
              {
                label: "Nothing typed",
                render: () => (
                  <NamePreview seed={EXAMPLE_ADDRESS} handle="" parent="bchip.eth" address={EXAMPLE_ADDRESS} />
                )
              },
              {
                label: "63 characters",
                render: () => (
                  <NamePreview
                    seed={EXAMPLE_ADDRESS}
                    handle={"a".repeat(63)}
                    parent="bchip.eth"
                    address={EXAMPLE_ADDRESS}
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote when="Sign-up's Pick your name, above the field and on the step that sets it on Base" />
      </KitSection>

      <KitSection
        name="Name avatar"
        purpose="Who money goes to, as a face: a name's own avatar, else the butterfly drawn from its address."
        source="@bluechip/ui/bluechip/name-avatar"
        usedIn={["funding", "assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Butterfly (a bluechip name, or none)",
                render: () => <NameAvatar address={EXAMPLE_ADDRESS} size="lg" />
              },
              {
                label: "Its avatar didn't load",
                render: () => <NameAvatar address={EXAMPLE_ADDRESS} src="/missing-example-avatar.png" size="lg" />
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="The withdraw field's resolved name, the withdraw review and the assistant's withdrawal card"
          props={[[
            "src",
            "An outside name's avatar through the server (/art/ens/<name>); a bluechip name passes none."
          ]]}
        />
      </KitSection>

      <KitSection
        name="ENS name"
        purpose="Any ENS name on one line: a long one keeps its start and its parent, the whole name on hover, focus or tap."
        source="@bluechip/ui/bluechip/ens-name"
        usedIn={["settings", "activity", "portfolio", "funding", "assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Short", render: () => <EnsNameExample name="alice.bchip.eth" /> },
              { label: "Long bluechip name", render: () => <EnsNameExample name={LONG_NAME} /> },
              {
                label: "Long outside name",
                render: () => <EnsNameExample name="averyveryverylongname.eth" width={160} />
              },
              { label: "Agent's name", render: () => <EnsNameExample name="momentum.alice.bchip.eth" width={150} /> },
              { label: "With address", render: () => <EnsNameExample name="alice.bchip.eth" address /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Wherever a name is shown, except in a text box"
          props={[
            ["address", "Shown with the whole name when it's opened."],
            ["interactive", "Off inside a row you press: the whole name in the row's tooltip instead."]
          ]}
          copy={["The parent always shows: averyvery….bchip.eth, never avery…"]}
        />
      </KitSection>

      <KitSection
        name="Name badge"
        purpose="Your name under bchip.eth, the address it points to on hover, and Copy."
        source="@bluechip/ui/bluechip/name-badge"
        usedIn={["welcome", "settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <NameBadgeExample /> },
              { label: "Long name", render: () => <NameBadgeExample name={LONG_NAME} /> },
              { label: "Loading", render: () => <NameBadgeExample state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Wherever your name is shown"
          props={[["address", "Shown when the name is opened, never in the badge."]]}
        />
      </KitSection>

      <KitSection
        name="Gas mode picker"
        purpose="Who pays gas for your trades."
        source="@bluechip/ui/bluechip/gas-mode-picker"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <GasExample /> },
              { label: "Plan limits it", render: () => <GasExample allowed={["sponsoredFirst", "usdcOnly"]} /> },
              {
                label: "In its card",
                render: () => (
                  <SettingsSection
                    title="Gas"
                    description="Who pays for your trades' gas. Safety actions, like pausing an agent, are always sponsored."
                    illustration="bolt"
                  >
                    <div className="py-5">
                      <GasExample heading={false} />
                    </div>
                  </SettingsSection>
                )
              },
              {
                label: "Loading",
                render: () => <GasModePicker state="loading" budget={{ used: 0, limit: 2, resetsAt: "1 December" }} />
              },
              {
                label: "Didn't load",
                render: () => (
                  <GasModePicker
                    state="error"
                    budget={{ used: 0, limit: 2, resetsAt: "1 December" }}
                    onRetry={() => undefined}
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="In settings, once"
          props={[
            ["allowed", "The modes the plan allows; others show, disabled."],
            [
              "budget",
              "This month's sponsored dollars used, the limit and when it resets; left out where the page shows it."
            ],
            ["heading", "Off when its settings card already says what it is."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Plan options"
        purpose="The three plans side by side, each with its price, its fee per trade and what it includes."
        source="@bluechip/ui/bluechip/plan-option"
        usedIn={["pricing", "landing", "settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Pricing", render: () => <PlanOptions state="pricing" /> },
              { label: "Your plan", render: () => <PlanOptions state="yours" /> },
              { label: "Loading", render: () => <PlanOptions state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Props"
          props={[
            ["feeRate", "The plan's headline figure: bluechip's fee per trade."],
            ["price", "Dollars for the period shown; the digits roll when it changes. null for Free."],
            ["featured", "The plan the page suggests, or yours on your plan page."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Plan and usage"
        purpose="Your plan and what it counts."
        source="@bluechip/ui/bluechip/plan-card"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Ready", render: () => <PlanAndUsage state="ready" /> },
              { label: "Raised for you", render: () => <PlanAndUsage state="raised" /> },
              { label: "Loading", render: () => <PlanAndUsage state="loading" /> },
              { label: "Didn't load", render: () => <PlanAndUsage state="error" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the plan page"
          props={[["note", "What support changed for you alone."], [
            "items",
            "Each limit used, with its period and reset."
          ]]}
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
              { label: "Passkeys", render: () => <PasskeysCard /> },
              { label: "One passkey", render: () => <PasskeysCard single /> },
              { label: "Passkey left behind", render: () => <PasskeysCard leftBehind /> },
              {
                label: "Passkeys loading",
                render: () => (
                  <SecurityCardWaiting title="Passkeys" illustration="passkey" what="your passkeys" failed={false} />
                )
              },
              {
                label: "Passkeys didn't load",
                render: () => (
                  <SecurityCardWaiting title="Passkeys" illustration="passkey" what="your passkeys" failed />
                )
              },
              { label: "Recovery key", render: () => <RecoveryCard state="ready" /> },
              { label: "No recovery key", render: () => <RecoveryCard state="none" /> },
              { label: "Recovery asked", render: () => <RecoveryCard state="asked" /> },
              { label: "Devices", render: () => <DevicesCard /> },
              {
                label: "Devices didn't load",
                render: () => <SecurityCardWaiting title="Devices" illustration="devices" what="your devices" failed />
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="On the security page"
          copy={[
            "Cancel recovery needs no Face ID: it only takes power away.",
            "Say when it can go through: on Wed 2 Dec, 09:40, in 34 h."
          ]}
        />
      </KitSection>

      <KitSection
        name="Security log row"
        purpose="One action on your account, and how it ended."
        source="@bluechip/ui/bluechip/security-log-row"
        usedIn={["security"]}
      >
        <InContext frame="card" className="rounded-lg bg-white px-5">
          <StateSwitch
            states={[
              {
                label: "Allowed",
                render: () => (
                  <SecurityLogRow
                    summary="Added a recovery key"
                    actor="You"
                    via="on the web"
                    device="Safari on Mac"
                    at="Today at 09:41"
                    outcome="allowed"
                    icon="key"
                  />
                )
              },
              {
                label: "Refused",
                render: () => (
                  <SecurityLogRow
                    summary="Tried to buy $300 of Tesla"
                    actor="Nimbus"
                    at="Yesterday at 18:20"
                    outcome="refused"
                    reason="Over its daily budget"
                    icon="agent"
                  />
                )
              },
              {
                label: "Failed",
                render: () => (
                  <SecurityLogRow
                    summary="Removed a passkey"
                    actor="You"
                    via="on the web"
                    at="Sun 29 Nov at 21:40"
                    outcome="failed"
                    reason="Base turned it down, so nothing changed."
                    icon="key"
                  />
                )
              },
              { label: "Loading", render: () => <SecurityLogRow state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Recent activity on security"
          props={[["device", "The browser, never an address."], ["reason", "Why it was refused or failed."]]}
        />
      </KitSection>

      <KitSection
        name="Audit log"
        purpose="Everything that happened to your account, by day."
        source="@bluechip/ui/components/table"
        usedIn={["audit"]}
      >
        <InContext frame="card">
          <AuditLog />
        </InContext>
        <UsageNote
          when="On the audit log page"
          copy={["Entries read as what happened: You changed Nimbus's rules with Face ID."]}
        />
      </KitSection>

      <KitSection
        name="Danger zone"
        purpose="Pause or remove every agent at once."
        source="@bluechip/ui/layout/settings-section"
        usedIn={["settings"]}
      >
        <InContext frame="card">
          <DangerZone />
        </InContext>
        <UsageNote
          when="Last in settings, with agents"
          copy={["Say what stays: Your stocks and cash stay in your account."]}
        />
      </KitSection>

      <KitSection
        name="Export row"
        purpose="A file you asked for, building then ready."
        source="@bluechip/ui/bluechip/export-row"
        usedIn={["settings"]}
      >
        <InContext frame="card" className="rounded-lg bg-white px-5">
          <StateSwitch
            states={[
              { label: "Building", render: () => <ExportExample initial="building" /> },
              { label: "Ready", render: () => <ExportExample initial="ready" /> },
              { label: "Didn't build", render: () => <ExportExample initial="failed" /> },
              { label: "Link ran out", render: () => <ExportExample initial="ranOut" /> }
            ]}
          />
        </InContext>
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
