// An account's public profile (`/u/<handle>`): what it holds in percents, and its public agents, each in its states.
import { ProfileAgents, type ProfileAgentView, ProfileHoldings } from "@bluechip/ui/bluechip/account-profile"
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const PARTS = [
  { id: "NVDA", label: "NVDA", percent: 41 },
  { id: "AAPL", label: "AAPL", percent: 22 },
  { id: "MSFT", label: "MSFT", percent: 14 },
  { id: "others", label: "Other stocks", percent: 3 },
  { id: "cash", label: "Cash", percent: 20 }
]

// Example agents, marked as examples by their names.
const AGENTS: ReadonlyArray<ProfileAgentView> = [
  {
    name: "Example momentum",
    fullName: "momentum.example.bchip.eth",
    art: <AgentAvatar seed="0x5e1f0000000000000000000000000000000b1c4f-1" size="lg" />,
    status: { label: "Active", tone: "positive" },
    verified: true,
    listed: true
  },
  {
    name: "Example dividends",
    fullName: "dividends.example.bchip.eth",
    art: <AgentAvatar seed="0x5e1f0000000000000000000000000000000b1c4f-2" size="lg" />,
    status: { label: "Paused", tone: "attention" },
    verified: false,
    listed: false
  }
]

export function ProfileSections() {
  return (
    <>
      <KitSection
        name="Profile holdings"
        purpose="What an account holds on its public profile: one strip and each part's share, in whole percents."
        source="@bluechip/ui/bluechip/account-profile"
        usedIn={["accountProfile"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Several stocks", render: () => <ProfileHoldings parts={PARTS} /> },
              {
                label: "All cash",
                render: () => <ProfileHoldings parts={[{ id: "cash", label: "Cash", percent: 100 }]} />
              },
              { label: "Loading", render: () => <ProfileHoldings state="loading" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="A public profile whose owner shows what they hold"
          copy={["Percents only, never dollars. Hidden when the owner turns it off."]}
        />
      </KitSection>

      <KitSection
        name="Profile agents"
        purpose="An account's public agents on its profile, each leading to its own profile."
        source="@bluechip/ui/bluechip/account-profile"
        usedIn={["accountProfile"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Two agents",
                render: () => (
                  <ProfileAgents
                    agents={AGENTS}
                    renderLink={(_, children) => <a href="#profile-agents">{children}</a>}
                  />
                )
              },
              {
                label: "None",
                render: () => (
                  <ProfileAgents
                    agents={[]}
                    renderLink={() => null}
                    empty={<p className="text-body-sm text-g-500">No public agents yet.</p>}
                  />
                )
              },
              { label: "Loading", render: () => <ProfileAgents state="loading" renderLink={() => null} /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="A public profile"
          props={[["renderLink", "Wraps each row in the app's router link to /agent/<label>."]]}
        />
      </KitSection>
    </>
  )
}
