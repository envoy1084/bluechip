// An agent's name and its public profile's parts: the name on its page with the check's badge, the profile's header
// with its art, and the check against Base with every value it compared.
import { AgentName } from "@bluechip/ui/bluechip/agent-name"
import { ChainCheck, type ChainCheckRow } from "@bluechip/ui/bluechip/chain-check"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { paintButterfly } from "@bluechip/ui/lib/butterfly"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const NAME = "momentum.alice.bchip.eth"
const LONG_NAME = "a-very-long-agent-name-for-a-rebalancer.alice.bchip.eth"
const PROFILE_LINK = <a href="#agent-name" className="text-label-sm font-medium text-blue hover:underline">
  View profile
</a>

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
  {
    label: "Account address",
    value: "0x7a3F9C41b2E08d5A6c1F4e9B03D7a2C58e61B9d4",
    hint: "Where its money is, and what its name points to.",
    href: "#"
  },
  {
    label: "Session key",
    value: "0x91c4E7d2A0b3f5C68e19D4a7B2c0E5f31d8a77aE",
    hint: "The agent's own key. It signs its trades and holds nothing.",
    href: "#"
  },
  {
    label: "Configuration",
    value: "0x3c44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    hint: "Its limits, as Base stores them for its session.",
    href: "#"
  },
  {
    label: "Terms",
    value: "0x5f2a9c1e7b3d4a6f8e0c2b4d6a8f0e1c3b5d7f9a2c4e6b8d0f1a3c5e7b9d1f3a",
    hint: "A fingerprint of those limits. The same terms limit agents the same way."
  },
  { label: "Rules engine", value: "v0", hint: "The release of bluechip's contracts it runs on." }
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
    >
      <p className="text-label-sm text-g-500">Rules locked until Mon 22 Feb</p>
    </ProfileHeader>
  )
}

export function NameSections() {
  return (
    <>
      <KitSection
        name="Agent name"
        purpose="An agent's name under yours, the check against Base, and its public profile."
        source="@bluechip/ui/bluechip/agent-name"
        usedIn={["agents"]}
      >
        <InContext frame="card" className="rounded-lg bg-white p-5">
          <StateSwitch
            states={[
              {
                label: "Checked on chain",
                render: () => <AgentName name={NAME} check="verified" profile={PROFILE_LINK} />
              },
              {
                label: "Doesn't match",
                render: () => <AgentName name={NAME} check="mismatch" profile={PROFILE_LINK} />
              },
              { label: "Checking", render: () => <AgentName name={NAME} profile={PROFILE_LINK} /> },
              {
                label: "Long name",
                render: () => (
                  <div className="max-w-[340px]">
                    <AgentName name={LONG_NAME} check="verified" profile={PROFILE_LINK} />
                  </div>
                )
              },
              { label: "Loading", render: () => <AgentName state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Under the agent's name on its page"
          copy={["Checked on chain, never verified. Doesn't match the chain, when a record disagrees."]}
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
