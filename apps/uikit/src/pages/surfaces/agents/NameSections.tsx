// An agent's name and its public profile's parts: who it is on its page (`components/detail/identity/AgentIdentity.tsx`,
// `AgentNameSection.tsx`), the profile's header with its art, and the check against Base with every value it compared.
import { ChainCheck, type ChainCheckRow } from "@bluechip/ui/bluechip/chain-check"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { PublicAgentRow } from "@bluechip/ui/bluechip/public-agent-row"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { paintButterfly } from "@bluechip/ui/lib/butterfly"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const NAME = "momentum.alice.bchip.eth"
const SEED = "0x7a3f9c41b2e08d5a6c1f4e9b03d7a2c58e61b9d4-2"

/** An example butterfly as an image, painted from an example seed, as the server's art would be. */
function useButterflyImage(seed: string): string {
  const [url] = useState(() => {
    const canvas = document.createElement("canvas")
    paintButterfly(canvas, seed)
    const scaled = document.createElement("canvas")
    scaled.width = canvas.width * 32
    scaled.height = canvas.width * 32
    const context = scaled.getContext("2d")
    if (context === null) return ""
    context.fillStyle = "#f4f6fb"
    context.fillRect(0, 0, scaled.width, scaled.height)
    context.imageSmoothingEnabled = false
    context.drawImage(canvas, 0, (scaled.height - canvas.height * 32) / 2, canvas.width * 32, canvas.height * 32)
    return scaled.toDataURL()
  })
  return url
}

// An example header: blue pixels scattered on a pale field, as the server's header art is.
const HEADER = `data:image/svg+xml;charset=utf-8,${
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 10" shape-rendering="crispEdges"><rect width="30" height="10" fill="#eef2ff"/>${
      Array.from({ length: 60 }, (_, index) =>
        `<rect x="${(index * 7) % 30}" y="${(index * 3) % 10}" width="1" height="1" fill="${
          ["#2a5bff", "#7d9bff", "#c7d4ff"][index % 3]
        }"/>`).join("")
    }</svg>`
  )
}`

const ROWS: ReadonlyArray<ChainCheckRow> = [
  { label: "Account address", value: "0x7a3F9C41b2E08d5A6c1F4e9B03D7a2C58e61B9d4", hint: "Holds its money", href: "#" },
  { label: "Session key", value: "0x91c4E7d2A0b3f5C68e19D4a7B2c0E5f31d8a77aE", hint: "Signs its trades", href: "#" },
  {
    label: "Configuration",
    value: "0x3c44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    hint: "Its limits on Base",
    href: "#"
  },
  {
    label: "Terms",
    value: "0x5f2a9c1e7b3d4a6f8e0c2b4d6a8f0e1c3b5d7f9a2c4e6b8d0f1a3c5e7b9d1f3a",
    hint: "Its limits' fingerprint"
  },
  { label: "Guard", value: "0x0B3a7e4C9d21F5b86A0c3E7d9F1b4A6c8E2d5F70", hint: "Checks every trade", href: "#" },
  { label: "Rules engine", value: "v0", hint: "bluechip's contracts" }
]

function ProfileHeaderExample() {
  const avatar = useButterflyImage("0x7a3f9c41b2e08d5a6c1f4e9b03d7a2c58e61b9d4-2")
  return (
    <ProfileHeader
      header={HEADER}
      avatar={avatar}
      title={<EnsName name={NAME} parentClassName="text-g-400" />}
      subtitle={
        <span className="flex items-baseline gap-1">
          An agent of <EnsName name="alice.bchip.eth" className="font-medium text-ink" />
        </span>
      }
      aside={<StatusPill tone="positive">Active</StatusPill>}
    />
  )
}

type Identity = "named" | "unnamed" | "noAccountName" | "draft" | "removed"

/** Who the agent is in public on its page: its card as its profile shows it, then its name and public settings. */
function AgentIdentity({ identity }: { readonly identity: Identity }) {
  const avatar = useButterflyImage(SEED)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [named, setNamed] = useState(identity === "named")

  if (identity === "draft" || identity === "removed") {
    return (
      <IllustratedEmpty
        illustration="certificate"
        title={identity === "draft" ? "No name until it's locked" : "Removed"}
      >
        {identity === "draft" ?
          "Once its rules are locked, it gets its own name under yours, with a public profile anyone can check." :
          "A removed agent's name and profile are taken down."}
      </IllustratedEmpty>
    )
  }

  // Giving it a name fails once in the kit, to show what that says; the second try lands.
  const giveName = () => {
    setSaving(true)
    setTimeout(() => {
      setSaving(false)
      if (failed) setNamed(true)
      else setFailed(true)
    }, 700)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {named ?
        (
          <ProfileHeader
            header={HEADER}
            avatar={avatar}
            title={<EnsName name={NAME} parentClassName="text-g-400" />}
            subtitle={
              <span className="flex max-w-full min-w-0 items-baseline gap-1">
                <span className="shrink-0">An agent of</span>
                <EnsName name="alice.bchip.eth" className="font-medium text-ink" />
              </span>
            }
            aside={
              <span className="flex items-center gap-2">
                <CopyButton
                  text="https://bluechip.markets/agent/momentum.alice"
                  what="the link to its profile"
                  size="md"
                />
                <ButtonLink size="sm" variant="secondary" href="#agent-identity">
                  View profile<Icon name="arrow-up-right" size={14} />
                </ButtonLink>
              </span>
            }
          />
        ) :
        (
          <ProfileHeader
            header={HEADER}
            avatar={avatar}
            title="Nimbus"
            subtitle={identity === "noAccountName" ?
              "No name yet: claim yours, then give it one under it." :
              "No name: turn it on below to give it one under yours."}
          />
        )}
      <SettingsSection>
        {identity === "noAccountName" ?
          (
            <SettingsRow title="No name yet" description="Its name goes under yours, so your account needs one first.">
              <Button variant="secondary" size="sm">Claim your name</Button>
            </SettingsRow>
          ) :
          named ?
          (
            <SettingsRow title="Its name" description={<EnsName name={NAME} className="font-medium text-g-700" />}>
              <Button variant="secondary" size="sm">
                <Icon name="edit" size={14} />Change
              </Button>
            </SettingsRow>
          ) :
          (
            <SettingsRow
              title="No name yet"
              description={failed ? "We couldn't give it one just now. Try again." : "Give it one under yours."}
            >
              <Button variant="secondary" size="sm" loading={saving} onClick={giveName}>Give it a name</Button>
            </SettingsRow>
          )}
        {named ? <PublicAgentRow checked /> : <PublicAgentRow checked={false} unavailable="Give it a name first" />}
      </SettingsSection>
    </div>
  )
}

export function NameSections() {
  return (
    <>
      <KitSection
        name="Agent identity"
        purpose="Who an agent is in public: its card as its profile shows it, its name under yours, and its settings."
        source="@bluechip/ui/bluechip/profile-header"
        usedIn={["agents"]}
      >
        <StateSwitch
          states={([
            ["Named", "named"],
            ["No name", "unnamed"],
            ["No name of yours", "noAccountName"],
            ["Not locked", "draft"],
            ["Removed", "removed"]
          ] as const).map(([label, identity]) => ({
            label,
            render: () => (
              <InContext>
                <AgentIdentity identity={identity} />
              </InContext>
            )
          }))}
        />
        <UsageNote
          when="Copy"
          copy={[
            "A name goes under yours: momentum.alice.bchip.eth.",
            "Give it a name fails once in the kit, to show what it says."
          ]}
        />
      </KitSection>

      <KitSection
        name="Profile header"
        purpose="The top of a public profile: its header art, the avatar over its edge, then who it is."
        source="@bluechip/ui/bluechip/profile-header"
        usedIn={["agentProfile"]}
      >
        <StateSwitch
          states={[
            { label: "Ready", render: () => <ProfileHeaderExample /> },
            { label: "Loading", render: () => <ProfileHeader state="loading" /> }
          ]}
        />
        <UsageNote
          when="A public agent profile"
          props={[["header, avatar", "The art's URLs, drawn from the agent's seed (its account and lane)."]]}
        />
      </KitSection>

      <KitSection
        name="Chain check"
        purpose="What a check against Base found, with every value to read on Basescan."
        source="@bluechip/ui/bluechip/chain-check"
        usedIn={["agentProfile"]}
      >
        <StateSwitch
          states={[
            {
              label: "Checked",
              render: () => (
                <ChainCheck
                  verdict="verified"
                  summary="Its records match what Base holds for its session, so Base enforces the limits they point to."
                  rows={ROWS}
                />
              )
            },
            {
              label: "Doesn't match",
              render: () => (
                <ChainCheck
                  verdict="mismatch"
                  summary="Its terms record doesn't match what Base holds for its session. Don't rely on this name's records."
                  rows={ROWS.map((row) => row.label === "Terms" ? { ...row, mismatch: true } : row)}
                />
              )
            },
            {
              label: "Couldn't check",
              render: () => (
                <ChainCheck
                  verdict="unreadable"
                  summary="Base or its records couldn't be read just now. Try again in a moment."
                  rows={ROWS}
                />
              )
            },
            { label: "Loading", render: () => <ChainCheck state="loading" /> }
          ]}
        />
        <UsageNote
          when="A public agent profile"
          copy={["Each value shortened with Copy and a link to Basescan; the mismatched one marked in red."]}
        />
      </KitSection>
    </>
  )
}
