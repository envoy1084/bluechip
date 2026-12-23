// The settings page's name sections: the field a name is picked in, its preview, a name's face and line, the badge,
// and your name's dialog.
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { EnsNameExample, LONG_NAME, NameBadgeExample, NameFieldExample, NameFieldLoading } from "./NameCards.tsx"
import { NameDialog, ProfileRowLoading } from "./NameDialog.tsx"

// An example account's address, marked as one.
const EXAMPLE_ADDRESS = "0x5e1f0000000000000000000000000000000b1c4f"

/** The name sections, in the page's order. */
export function NameSections() {
  return (
    <>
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
        usedIn={["welcome", "settings"]}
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
        <UsageNote when="Above the name field, at sign-up and in Your name, and on the step that sets it on Base" />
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
        name="Your name"
        purpose="Your name's dialog from Settings: claim one, or change it, remove it and share your public profile."
        source="@bluechip/ui/components/dialog"
        usedIn={["settings", "welcome"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Claim", render: () => <NameDialog state="claim" /> },
              { label: "Yours", render: () => <NameDialog state="mine" /> },
              { label: "Changed lately", render: () => <NameDialog state="locked" /> },
              { label: "Setting it on Base", render: () => <NameDialog state="settingOnBase" /> },
              { label: "Names unavailable", render: () => <NameDialog state="unavailable" /> },
              { label: "Loading", render: () => <NameDialog state="loading" /> },
              { label: "Didn't load", render: () => <NameDialog state="failed" /> },
              {
                label: "Profile loading",
                render: () => (
                  <div className="max-w-[440px] divide-y divide-g-100 border-t border-g-100">
                    <ProfileRowLoading />
                  </div>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="The Address row's Your name button, and sign-up's Pick your name"
          copy={[
            "A name claimed or changed is set on Base with the Face ID the same tap starts.",
            "Removing asks again in place: It stops pointing to your account, and anyone can claim it after you."
          ]}
        />
      </KitSection>
    </>
  )
}
