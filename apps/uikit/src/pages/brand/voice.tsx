import { AGENT_STATES, type AgentState, AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import {
  AUTOMATION_WORDS,
  INTENT_STATUS,
  SIDE_BY_SIDE,
  type StatusWords,
  TRANSFER_STATUS,
  WORDS
} from "./voice/words.ts"

const RULES: ReadonlyArray<readonly [rule: string, example: string]> = [
  ["Write as people speak: a sentence, commas, joining words.", "$50 of Nvidia, every Friday at 10:00"],
  ["Never a middle dot between things; a comma or “and”.", "Chainlink $152.04, 0.3% apart"],
  ["Say what happened, then what didn't, then what to do.", "Base didn't take it. Nothing was bought. Try again."],
  ["Name the thing: the agent, the stock, the limit.", "Tech picker isn't locked yet"],
  ["Numbers through the formatters: cents, signs, a true minus.", "+$224.10, −$3.00, 0.8268 shares"],
  ["Times in your own zone, said when they matter.", "Locked with Face ID until 21 Feb"],
  ["Never promise or hint at returns. Prices go down as well as up.", "Agents act only on the limits you set."],
  ["Sentence case for everything, titles and buttons too.", "Review withdrawal"]
]

function Pills({ words }: { readonly words: ReadonlyArray<StatusWords> }) {
  return (
    <InContext className="flex flex-wrap gap-2">
      {words.map((word) => <StatusPill key={word.label} tone={word.tone}>{word.label}</StatusPill>)}
    </InContext>
  )
}

export function VoicePage() {
  return (
    <KitPage
      title="Voice"
      intro="bluechip talks like a calm friend who knows money: plain words, whole sentences, the thing by its name, and never a promise about returns. These are the web app's own words."
    >
      <KitSection
        name="Words"
        purpose="One word per idea, the one people use. The machinery underneath (session keys, policies, UserOps) stays underneath."
        source="apps/web/src/lib"
        usedIn={["every screen"]}
      >
        <div className="overflow-x-auto rounded-lg bg-white shadow-e1">
          <table className="w-full min-w-[620px] border-collapse text-body-sm">
            <thead>
              <tr className="bg-g-50 text-left text-caption font-semibold text-g-500">
                <th scope="col" className="border-b border-g-100 px-4 py-3">Say</th>
                <th scope="col" className="border-b border-g-100 px-4 py-3">Not</th>
                <th scope="col" className="border-b border-g-100 px-4 py-3">Why</th>
              </tr>
            </thead>
            <tbody>
              {WORDS.map((word) => (
                <tr key={word.say} className="border-b border-g-100 last:border-0">
                  <td className="px-4 py-3 font-semibold text-gain">{word.say}</td>
                  <td className="px-4 py-3 text-loss line-through decoration-loss/40">{word.notTo}</td>
                  <td className="px-4 py-3 text-g-600">{word.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <UsageNote
          when="Every string a person reads, in the app, the assistant's replies, notifications and Telegram. The help center and the legal pages may name the parts (Kernel, Namera) where they explain them."
          copy={[
            "The web app still says “policies” in a few places (“Checking its policies…”); new copy says limits or rules."
          ]}
        />
      </KitSection>

      <KitSection
        name="Status words"
        purpose="Where things stand, in the words and tones every screen and chat card shares: one map per concept in the web app's lib/."
        source="apps/web/src/lib/intentStatus.ts, automationWords.ts, activityText.ts"
        usedIn={["activity", "agents", "approvals", "assistant", "automations", "intents"]}
      >
        <StateSwitch
          label="Concept"
          states={[
            { label: "A trade", render: () => <Pills words={INTENT_STATUS} /> },
            {
              label: "An agent",
              render: () => (
                <InContext className="flex flex-wrap gap-2">
                  {(Object.keys(AGENT_STATES) as ReadonlyArray<AgentState>).map((state) => (
                    <AgentStatus key={state} state={state} />
                  ))}
                </InContext>
              )
            },
            { label: "An automation", render: () => <Pills words={AUTOMATION_WORDS} /> },
            { label: "Cash in and out", render: () => <Pills words={TRANSFER_STATUS} /> }
          ]}
        />
        <UsageNote
          when="Any state shown as a pill. Take the label and the tone from the map; never write a status on a screen of its own."
          copy={[
            "Labels are short and human: “Didn't go through”, “Done for today”, “On its way”.",
            "Tones say how it went, not how to feel: a blocked trade is negative, the limit worked."
          ]}
        />
      </KitSection>

      <KitSection
        name="Copy rules"
        purpose="How a line is built, whatever it says."
        source="AGENTS.md, Screens and copy"
        usedIn={["every screen"]}
      >
        <ul className="grid gap-2 rounded-lg bg-white p-5 shadow-e1">
          {RULES.map(([rule, example]) => (
            <li
              key={rule}
              className="grid gap-1 border-b border-g-100 pb-2.5 last:border-0 last:pb-0 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] sm:gap-6"
            >
              <span className="text-body-sm text-ink">{rule}</span>
              <span className="text-body-sm text-g-600">“{example}”</span>
            </li>
          ))}
        </ul>
        <UsageNote when="Before shipping a string, read it aloud. If you wouldn't say it to a friend across a table, rewrite it." />
      </KitSection>

      <KitSection
        name="Side by side"
        purpose="Real strings from the web app, beside how they'd read written the wrong way."
        source="apps/web/src"
        usedIn={["intents", "stocks", "agents", "funding", "landing", "shared LoadProblem"]}
      >
        <StateSwitch
          label="Where"
          states={SIDE_BY_SIDE.map((pair) => ({
            label: pair.where,
            render: () => (
              <div className="grid gap-3 md:grid-cols-2">
                <InContext className="grid content-start gap-2">
                  <span className="flex items-center gap-1.5 text-label font-semibold text-gain">
                    <Icon name="check-circle" size={16} />bluechip says
                  </span>
                  <p className="text-body text-ink">{pair.good}</p>
                </InContext>
                <InContext className="grid content-start gap-2">
                  <span className="flex items-center gap-1.5 text-label font-semibold text-loss">
                    <Icon name="close" size={16} />Never
                  </span>
                  <p className="text-body text-g-600 line-through decoration-loss/30">{pair.bad}</p>
                </InContext>
              </div>
            )
          }))}
        />
        <UsageNote when="When in doubt, find the nearest string the web app already has and say it the same way." />
      </KitSection>
    </KitPage>
  )
}
