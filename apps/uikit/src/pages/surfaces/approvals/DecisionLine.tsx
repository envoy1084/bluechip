// What a trade's rules decided (`features/intents/components/DecisionLine.tsx`, `DecisionNote.tsx`): a sentence with
// its icon, a wait as a `WaitingNote`, the plan's limit as a `LimitNotice`.
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { Decided } from "../agents/parts.tsx"

export function DecisionLineSection() {
  return (
    <KitSection
      name="Decision line"
      purpose="What its rules decided, in a sentence."
      source="@bluechip/ui/bluechip/waiting-note"
      usedIn={["intents", "agents", "automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Decided",
            render: () => (
              <InContext className="grid gap-2.5">
                <Decided icon="check-circle" tone="gain">Within its rules, so it sends it itself.</Decided>
                <Decided icon="face-id" tone="blue">Over its $100 limit, so it needs your approval.</Decided>
                <Decided icon="face-id" tone="blue">It's your own trade, so it waits for your Face ID.</Decided>
                <Decided icon="stop-sign" tone="loss">
                  Blocked by Fair price. The pool is 1.4% from Chainlink's price.
                </Decided>
                <Decided icon="clock" tone="warn">
                  Waiting: Base isn't answering right now. It tries again at 14:30.
                </Decided>
                <Decided icon="hourglass" tone="blue">
                  Not sent: your plan's limit of 500 agent trades a day is reached. It resets at 01:00.
                </Decided>
                <Decided icon="pause" tone="warn">
                  Not sent: bluechip has paused trading for now. Base is upgrading its network.
                </Decided>
              </InContext>
            )
          },
          {
            label: "Beside its status",
            render: () => (
              <InContext className="grid gap-2.5">
                <Decided icon="stop-sign" tone="loss">Fair price: the pool is 1.4% from Chainlink's price.</Decided>
              </InContext>
            )
          },
          {
            label: "Waiting",
            render: () => (
              <InContext className="grid max-w-[460px] gap-2.5">
                <WaitingNote reason="cash" retryAt="14:35" />
                <WaitingNote
                  reason="prices"
                  retryAt="14:30"
                  detail="Markets are closed, and it waits for them to open."
                />
                <WaitingNote reason="prices" retryAt="14:30" detail="Chainlink's price is too old to trade on." />
                <WaitingNote reason="dayEnding" retryAt="01:00" />
                <WaitingNote
                  reason="sponsoredGas"
                  retryAt="1 Jan"
                  action={<Button variant="secondary" size="sm">Change your gas setting</Button>}
                />
              </InContext>
            )
          },
          {
            label: "Refused by the plan",
            render: () => (
              <InContext className="max-w-[460px]">
                <LimitNotice
                  title="No more agent trades today"
                  resetsAt="01:00"
                  action={<Button variant="secondary" size="sm">See your plan</Button>}
                >
                  Your plan's limit of 500 agent trades a day is reached.
                </LimitNotice>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Props"
        props={[
          [
            "reason",
            "WaitingNote: cash, shares, chain, limit, approval, sponsoredGas, prices, gas, dayEnding; a wait with a line of its own passes detail."
          ],
          ["resetsAt", "LimitNotice: when the plan's limit frees up."]
        ]}
        copy={["Beside a Blocked pill, name only the rule and why."]}
      />
    </KitSection>
  )
}
