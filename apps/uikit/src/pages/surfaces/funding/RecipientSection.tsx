// Who a withdrawal goes to: the To field with an address, or a name looked up as you type, in each of its states.
import { RecipientField, type RecipientStatus } from "@bluechip/ui/bluechip/recipient-field"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { OTHER_ADDRESS } from "../money/examples.ts"

/** The field in one status, its text and checkbox kept in place. */
function RecipientExample(
  { status, typed, name }: { readonly status: RecipientStatus; readonly typed: string; readonly name?: string }
) {
  const [value, setValue] = useState(typed)
  const [acknowledged, setAcknowledged] = useState(false)
  return (
    <div className="max-w-[440px]">
      <RecipientField
        value={value}
        onValueChange={setValue}
        status={status}
        {...(name === undefined ? {} : { name, address: OTHER_ADDRESS })}
        problem="That isn't an address or a name. Try 0x… or a name like bob.bchip.eth."
        acknowledged={acknowledged}
        onAcknowledgedChange={setAcknowledged}
      />
    </div>
  )
}

const STATES: ReadonlyArray<readonly [label: string, status: RecipientStatus, typed: string, name?: string]> = [
  ["Nothing yet", "empty", ""],
  ["An address", "address", OTHER_ADDRESS],
  ["Neither", "invalid", "bob smith"],
  ["Looking up", "resolving", "bob", "bob.bchip.eth"],
  [
    "Looking up a long name",
    "resolving",
    "averyveryverylongnameforbluechip",
    "averyveryverylongnameforbluechip.bchip.eth"
  ],
  ["bluechip account", "bluechip", "bob", "bob.bchip.eth"],
  ["Base address", "base", "jesse.base.eth", "jesse.base.eth"],
  ["Any network", "anyChain", "nick.eth", "nick.eth"],
  ["Ethereum only", "ethereumOnly", "oldwallet.eth", "oldwallet.eth"],
  ["No address", "noAddress", "nobody.eth", "nobody.eth"],
  ["Couldn't look up", "unavailable", "bob", "bob.bchip.eth"]
]

export function RecipientSection() {
  return (
    <KitSection
      name="Recipient field"
      purpose="Who a withdrawal goes to: an address, or a name looked up as you type."
      source="@bluechip/ui/bluechip/recipient-field"
      usedIn={["funding"]}
    >
      <InContext frame="card">
        <StateSwitch
          states={STATES.map(([label, status, typed, name]) => ({
            label,
            render: () => <RecipientExample status={status} typed={typed} {...(name === undefined ? {} : { name })} />
          }))}
        />
      </InContext>
      <UsageNote
        when="The withdrawal's To field"
        props={[
          ["status", "Where it stands; the screen looks the name up and passes the address in."],
          ["acknowledged", "Ethereum only: the checkbox that must be ticked before sending."]
        ]}
        copy={["A bare handle is under bchip.eth: bob is bob.bchip.eth."]}
      />
    </KitSection>
  )
}
