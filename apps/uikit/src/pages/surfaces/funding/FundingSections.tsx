// Funding's parts: the deposit card and the moment cash lands, the Add cash dialog, the withdrawal, its amount and the
// address chip.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { DepositArrivedCard } from "@bluechip/ui/bluechip/deposit-arrived-card"
import { DepositCard } from "@bluechip/ui/bluechip/deposit-card"
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ACCOUNT_ADDRESS, CASH, OTHER_ADDRESS, PAYMENT_REQUEST } from "../money/examples.ts"
import { opens } from "../money/opens.ts"
import { OverlayHead } from "../money/OverlayHead.tsx"
import { ADD_CASH_LEAD, AddCashDialog, AddCashPanel } from "./AddCash.tsx"
import { WITHDRAW_LEAD, WithdrawBody, WithdrawButton, type WithdrawStep } from "./WithdrawFlow.tsx"

/** The first deposit's confetti, with a way to see it again. */
function FirstDeposit() {
  const [plays, setPlays] = useState(0)
  return (
    <div className="grid gap-3">
      <DepositArrivedCard key={plays} amount={2000} celebrate />
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setPlays(plays + 1)}>
        <Icon name="refresh" size={14} />Play again
      </Button>
    </div>
  )
}

function AddCashInPlace({ paper }: { readonly paper: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <InContext frame="sheet" className="max-w-[600px]">
        <OverlayHead title="Add cash" description={ADD_CASH_LEAD} />
        <AddCashPanel paper={paper} flat />
      </InContext>
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        Open the dialog
      </Button>
      <AddCashDialog open={open} onOpenChange={setOpen} paper={paper} />
    </div>
  )
}

const WITHDRAW_STEPS: ReadonlyArray<readonly [label: string, step: WithdrawStep]> = [
  ["Form", "form"],
  ["Not an address", "badAddress"],
  ["Couldn't prepare", "prepareFailed"],
  ["Opening filled in", "prefilled"],
  ["Review", "review"],
  ["Review, to a name", "reviewName"],
  ["First transaction", "reviewFirst"],
  ["No answer after Face ID", "reviewUnknown"],
  ["Didn't go through", "failed"]
]

export function FundingSections() {
  return (
    <>
      <KitSection
        name="Deposit card"
        purpose="Where to send USDC, and the moment it lands."
        source="@bluechip/ui/bluechip/deposit-card"
        usedIn={["funding"]}
      >
        <StateSwitch
          states={[
            {
              label: "Address",
              render: () => (
                <InContext>
                  <DepositCard address={ACCOUNT_ADDRESS} paymentRequest={PAYMENT_REQUEST} />
                </InContext>
              )
            },
            {
              label: "With a name",
              render: () => (
                <InContext>
                  <DepositCard address={ACCOUNT_ADDRESS} name="alice.bchip.eth" paymentRequest={PAYMENT_REQUEST} />
                </InContext>
              )
            },
            {
              label: "No name yet",
              render: () => (
                <InContext>
                  <DepositCard
                    address={ACCOUNT_ADDRESS}
                    paymentRequest={PAYMENT_REQUEST}
                    footer={
                      <button
                        type="button"
                        onClick={opens("Your name")}
                        className="cursor-pointer justify-self-start text-label font-medium text-blue hover:underline"
                      >
                        Claim a name to share instead
                      </button>
                    }
                  />
                </InContext>
              )
            },
            {
              label: "Name loading",
              render: () => (
                <InContext>
                  <DepositCard address={ACCOUNT_ADDRESS} nameState="loading" paymentRequest={PAYMENT_REQUEST} />
                </InContext>
              )
            },
            {
              label: "With a long name",
              render: () => (
                <InContext>
                  <DepositCard
                    address={ACCOUNT_ADDRESS}
                    name="averyveryverylongnameforbluechip.bchip.eth"
                    paymentRequest={PAYMENT_REQUEST}
                  />
                </InContext>
              )
            },
            {
              label: "Arrived",
              render: () => (
                <InContext>
                  <DepositArrivedCard amount={500} from={OTHER_ADDRESS} />
                </InContext>
              )
            },
            {
              label: "First deposit",
              render: () => (
                <InContext>
                  <FirstDeposit />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["paymentRequest", "The QR code: an EIP-681 USDC transfer on Base."],
            ["name", "Your name under bchip.eth, to share instead; the QR code stays the address."],
            ["nameState", "loading while your name is read, so the card doesn't jump."],
            ["footer", "Without a name: Claim a name to share instead, opening Your name in place of Add cash."],
            ["celebrate", "DepositArrivedCard: confetti, for cash that lands while Add cash is open."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Add cash dialog"
        purpose="Add cash from any signed-in page."
        source="@bluechip/ui/components/dialog"
        usedIn={["home", "portfolio", "stocks", "activity"]}
      >
        <StateSwitch
          states={[
            { label: "Real money", render: () => <AddCashInPlace paper={false} /> },
            { label: "Paper money", render: () => <AddCashInPlace paper /> }
          ]}
        />
        <UsageNote
          when="Paper money"
          copy={[
            "Get test money sits under the card, $1,000 a tap (less when less is left).",
            "\"$1,000 is on its way.\" once tapped; \"You've had today's $10,000 of test money. More at 01:00.\""
          ]}
        />
      </KitSection>

      <KitSection
        name="Withdraw flow"
        purpose="Amount and address, review, Face ID, then the result."
        source="@bluechip/ui/bluechip/passkey-button"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={WITHDRAW_STEPS.map(([label, step]) => ({
            label,
            render: () => (
              <div className="grid gap-3">
                <InContext frame="sheet">
                  <OverlayHead title="Withdraw cash" description={WITHDRAW_LEAD} />
                  <WithdrawBody step={step} />
                </InContext>
                <div className="justify-self-start">
                  <WithdrawButton />
                </div>
              </div>
            )
          }))}
        />
        <UsageNote
          when="Copy"
          copy={[
            "The review shows the name with its face, the whole address it signs to on hover.",
            "\"Base turned it down. Your cash is still in your account.\""
          ]}
        />
      </KitSection>

      <KitSection
        name="Money input"
        purpose="An amount with its limits and Max."
        source="@bluechip/ui/bluechip/money-input"
        usedIn={["funding"]}
      >
        <StateSwitch
          states={[
            {
              label: "Empty",
              render: () => (
                <InContext frame="sheet">
                  <MoneyInput
                    label="Amount"
                    currency="usdc"
                    available={CASH}
                    showMax
                    emptyHint={`You have ${formatMoney(CASH)} in cash.`}
                    overAvailable="Lower the amount."
                  />
                </InContext>
              )
            },
            {
              label: "More than your cash",
              render: () => (
                <InContext frame="sheet">
                  <MoneyInput
                    label="Amount"
                    currency="usdc"
                    available={CASH}
                    showMax
                    defaultValue={2000}
                    overAvailable="Lower the amount."
                  />
                </InContext>
              )
            },
            {
              label: "Off",
              render: () => (
                <InContext frame="sheet">
                  <MoneyInput
                    label="Amount"
                    currency="usdc"
                    available={CASH}
                    disabled
                    disabledReason="Withdrawals open once your first deposit lands."
                  />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["available", "Cash you can spend; more is an error."],
            ["overAvailable", "What to do about more: \"Lower the amount.\""],
            ["emptyHint", "The line while it's empty."],
            ["currency", "usd puts $ before; usdc the token after."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Address chip"
        purpose="An address on Base, with copy."
        source="@bluechip/ui/bluechip/address-chip"
        usedIn={["settings", "auth", "funding"]}
      >
        <StateSwitch
          states={[
            {
              label: "Short",
              render: () => (
                <InContext>
                  <AddressChip address={ACCOUNT_ADDRESS} />
                </InContext>
              )
            },
            {
              label: "Whole",
              render: () => (
                <InContext>
                  <AddressChip address={ACCOUNT_ADDRESS} full />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="When to use whole" copy={["Whole where every character matters before sending."]} />
      </KitSection>
    </>
  )
}
