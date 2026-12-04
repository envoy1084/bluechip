// A public agent's parts: its rules on its profile with Copy this agent, the banner atop a copy's review, and the
// switch that makes an agent public.
import { AgentRules } from "@bluechip/ui/bluechip/agent-rules"
import { CopyBanner } from "@bluechip/ui/bluechip/copy-banner"
import { PublicAgentRow } from "@bluechip/ui/bluechip/public-agent-row"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const CAN = ["Buys Apple, Nvidia and Microsoft", "Spends up to $250 a day, $100 at a time", "Sells to rebalance"]
const NEVER = ["Puts more than 30% in one stock", "Trades when prices are more than a minute old"]

const COPY = (
  <Button>
    <Icon name="copy" size={16} />Copy this agent
  </Button>
)

/** The switch, turned in place, saving for a moment. */
function PublicExample({ initial }: { readonly initial: boolean }) {
  const [on, setOn] = useState(initial)
  const [busy, setBusy] = useState(false)
  return (
    <SettingsSection title="Name">
      <PublicAgentRow
        checked={on}
        busy={busy}
        onCheckedChange={(next) => {
          setBusy(true)
          setTimeout(() => {
            setOn(next)
            setBusy(false)
          }, 600)
        }}
      />
    </SettingsSection>
  )
}

export function PublicSections() {
  return (
    <>
      <KitSection
        name="Agent rules"
        purpose="A public agent's rules in words, whether they're checked on chain, and Copy this agent."
        source="@bluechip/ui/bluechip/agent-rules"
        usedIn={["agentProfile"]}
      >
        <StateSwitch
          states={[
            { label: "Checked", render: () => <AgentRules can={CAN} never={NEVER} verified action={COPY} /> },
            { label: "Doesn't match", render: () => <AgentRules can={CAN} never={NEVER} verified={false} /> },
            { label: "Loading", render: () => <AgentRules state="loading" /> }
          ]}
        />
        <UsageNote
          when="A public agent's profile"
          copy={["No copy when its published rules don't match the chain."]}
        />
      </KitSection>

      <KitSection
        name="Copy banner"
        purpose="Atop a copy's review: which agent it copies, and what copying changed to fit it here."
        source="@bluechip/ui/bluechip/copy-banner"
        usedIn={["agents"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "As it is", render: () => <CopyBanner from="momentum.alice.bchip.eth" /> },
              {
                label: "With changes",
                render: () => (
                  <CopyBanner
                    from="momentum.alice.bchip.eth"
                    changes={[
                      "0x isn't offered here, so it trades on Aerodrome and KyberSwap only",
                      "Same rules, on the latest rules engine"
                    ]}
                  />
                )
              },
              {
                label: "Long name",
                render: () => (
                  <div className="max-w-[420px]">
                    <CopyBanner from="a-very-long-agent-name-for-a-rebalancer.alice.bchip.eth" />
                  </div>
                )
              }
            ]}
          />
        </InContext>
      </KitSection>

      <KitSection
        name="Public switch"
        purpose="Whether an agent's rules are public on its profile, and what that shows."
        source="@bluechip/ui/bluechip/public-agent-row"
        usedIn={["agents"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Public", render: () => <PublicExample initial /> },
              { label: "Private", render: () => <PublicExample initial={false} /> },
              {
                label: "No name",
                render: () => (
                  <SettingsSection title="Name">
                    <PublicAgentRow checked={false} unavailable="Give it a name first" />
                  </SettingsSection>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote when="An agent's Name section" copy={["On by default for an agent with a name."]} />
      </KitSection>
    </>
  )
}
