// The automations page's first section: the feature's screens whole, as the web app lays them out, each switched
// between its states, at a desktop's width and a phone's.
import { KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { PageAndPhone } from "../agents/PageAndPhone.tsx"
import { AutomationDetailScreen } from "./DetailScreen.tsx"
import { DIP, MONDAY, STANDING, STANDINGS } from "./examples.ts"
import { AutomationsListScreen, type ListState } from "./ListScreen.tsx"
import { NewAutomationScreen, type NewState } from "./NewAutomationScreen.tsx"

const LIST: ReadonlyArray<readonly [string, ListState]> = [
  ["Loaded", "loaded"],
  ["Filter finds none", "filterEmpty"],
  ["Loading", "loading"],
  ["No automations", "empty"],
  ["Didn't load", "error"]
]

const NEW: ReadonlyArray<readonly [string, NewState]> = [
  ["Ready to save", "ready"],
  ["Checking", "checking"],
  ["Something to fix", "problems"],
  ["Not checked", "failed"],
  ["Loading", "loading"],
  ["Didn't load", "error"]
]

export function ScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Every automation you have, your own and your agents'; one automation with its hero, results and runs; and a new one in the editor. Each in its states."
      source="apps/web/src/features/automations/screens"
      usedIn={["automations"]}
    >
      <h3 className="text-label font-semibold text-g-600">Your automations</h3>
      <StateSwitch
        label="Automations list state"
        states={LIST.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <AutomationsListScreen state={state} phone={phone} />} />
        }))}
      />
      <h3 className="pt-4 text-label font-semibold text-g-600">An automation</h3>
      <StateSwitch
        label="Automation page state"
        states={[
          ...STANDINGS.map((standing) => ({
            label: STANDING[standing].label,
            render: () => (
              <PageAndPhone
                render={(phone) => (
                  <AutomationDetailScreen
                    automation={standing === "active" ? MONDAY : DIP}
                    standing={standing}
                    phone={phone}
                  />
                )}
              />
            )
          })),
          {
            label: "Loading",
            render: () => (
              <PageAndPhone
                render={(phone) => <AutomationDetailScreen automation={DIP} state="loading" phone={phone} />}
              />
            )
          },
          {
            label: "Didn't load",
            render: () => (
              <PageAndPhone
                render={(phone) => <AutomationDetailScreen automation={DIP} state="error" phone={phone} />}
              />
            )
          }
        ]}
      />
      <h3 className="pt-4 text-label font-semibold text-g-600">A new automation</h3>
      <StateSwitch
        label="New automation state"
        states={NEW.map(([label, state]) => ({
          label,
          render: () => <PageAndPhone render={(phone) => <NewAutomationScreen state={state} phone={phone} />} />
        }))}
      />
      <UsageNote
        when="An automation is a trigger, checks and an action, saved for you or an agent; its runs end as trades. The list puts those needing a look first; the page reads what it does, who trades and how its runs went."
        copy={[
          "Every automation says what it does in one sentence, its stocks behind their chips and its amounts in bold."
        ]}
      />
    </KitSection>
  )
}
