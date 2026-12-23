// An agent on ERC-8004: its row on its page in each state, the new agent's review option, and the listing block on
// its public profile.
import { Erc8004Card, Erc8004Option, Erc8004Row, type Erc8004RowStatus } from "@bluechip/ui/bluechip/erc8004"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const EXPLAINER =
  "Lets other apps and AI agents find it and check its rules, in ERC-8004, the open directory of agents."

const LISTING = { agentId: "42", active: true, ensip25: true, tokenHref: "#", fileHref: "#" }

/** The row in one state; listing pretends for a moment, then lands. */
function RowExample({ initial, problem }: {
  readonly initial: Erc8004RowStatus
  readonly problem?: { readonly text: string; readonly quiet: boolean }
}) {
  const [status, setStatus] = useState(initial)
  return (
    <SettingsSection>
      <Erc8004Row
        status={status}
        listing={initial === "listed" ? LISTING : { ...LISTING, agentId: "2001" }}
        explainer={EXPLAINER}
        problem={problem}
        onList={() => {
          setStatus("listing")
          setTimeout(() => setStatus("listed"), 1200)
        }}
      />
    </SettingsSection>
  )
}

function OptionExample() {
  const [checked, setChecked] = useState(false)
  return <Erc8004Option checked={checked} onCheckedChange={setChecked} explainer={EXPLAINER} />
}

export function Erc8004Sections() {
  return (
    <>
      <KitSection
        name="ERC-8004 row"
        purpose="Listing a public agent on ERC-8004, and where it stands once listed."
        source="@bluechip/ui/bluechip/erc8004"
        usedIn={["agents"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Not listed", render: () => <RowExample initial="notListed" /> },
              { label: "Listing", render: () => <RowExample initial="listing" /> },
              { label: "Listed", render: () => <RowExample initial="listed" /> },
              {
                label: "Listed, inactive",
                render: () => (
                  <SettingsSection>
                    <Erc8004Row status="listed" listing={{ ...LISTING, active: false }} />
                  </SettingsSection>
                )
              },
              {
                label: "Face ID closed",
                render: () => (
                  <RowExample
                    initial="notListed"
                    problem={{ text: "You cancelled Face ID. Nothing was sent.", quiet: true }}
                  />
                )
              },
              {
                label: "Didn't list",
                render: () => (
                  <RowExample
                    initial="notListed"
                    problem={{
                      text: "Face ID didn't finish, or the request couldn't be sent. Nothing was sent.",
                      quiet: false
                    }}
                  />
                )
              },
              { label: "Not offered", render: () => <RowExample initial="notOffered" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="An agent's Name section, while it's public"
          copy={["Listing is a choice: off by default, one Face ID, and it can't be removed later."]}
        />
      </KitSection>

      <KitSection
        name="ERC-8004 option"
        purpose="Listing a new agent on ERC-8004 in the same lock, off until ticked."
        source="@bluechip/ui/bluechip/erc8004"
        usedIn={["agents"]}
      >
        <InContext frame="card">
          <div className="max-w-[520px]">
            <OptionExample />
          </div>
        </InContext>
      </KitSection>

      <KitSection
        name="ERC-8004 listing"
        purpose="A listed agent on its public profile: its id, links and feedback."
        source="@bluechip/ui/bluechip/erc8004"
        usedIn={["agentProfile"]}
      >
        <StateSwitch
          states={[
            {
              label: "With feedback",
              render: () => <Erc8004Card listing={LISTING} reputation="7 ratings, averaging 4.6" />
            },
            { label: "No feedback yet", render: () => <Erc8004Card listing={LISTING} reputation="No feedback yet" /> },
            {
              label: "Inactive",
              render: () => <Erc8004Card listing={{ ...LISTING, active: false }} reputation="No feedback yet" />
            }
          ]}
        />
      </KitSection>
    </>
  )
}
