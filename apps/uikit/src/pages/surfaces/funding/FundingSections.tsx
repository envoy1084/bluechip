// Funding's parts one by one: the deposit cards, the address chip, the Add cash dialog, the withdrawal and its amount.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { DepositArrivedCard } from "@bluechip/ui/bluechip/deposit-arrived-card"
import { DepositCard } from "@bluechip/ui/bluechip/deposit-card"
import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { OverlayHead } from "../money/AppScreen.tsx"
import { ACCOUNT_ADDRESS, CASH, OTHER_ADDRESS, PAYMENT_REQUEST } from "../money/examples.ts"
import { AddCashPanel } from "./AddCash.tsx"
import { WithdrawBody, WithdrawDialog, type WithdrawStep } from "./WithdrawFlow.tsx"

const ADD_CASH_LEAD = "Send USDC on Base to your bluechip account. It shows up here as soon as it lands."

function AddCashDialog({ arrived, paper }: { readonly arrived: boolean; readonly paper: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <InContext frame="sheet" className="max-w-[600px]">
        <OverlayHead title="Add cash" description={ADD_CASH_LEAD} />
        <AddCashPanel arrived={arrived} paper={paper} flat />
      </InContext>
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        Open it as the dialog
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Add cash</DialogTitle>
            <DialogDescription>{ADD_CASH_LEAD}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AddCashPanel arrived={arrived} paper={paper} flat />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const WITHDRAW_STEPS: ReadonlyArray<readonly [label: string, step: WithdrawStep]> = [
  ["Form", "form"],
  ["Not an address", "badAddress"],
  ["Couldn't prepare", "prepareFailed"],
  ["Review", "review"],
  ["First transaction", "reviewFirst"],
  ["Sending", "pending"],
  ["Sent", "sent"],
  ["Didn't go through", "failed"]
]

export function FundingSections() {
  return (
    <>
      <KitSection
        name="Deposit card"
        purpose="Your account's address on Base to copy, and its QR code: an EIP-681 request for a USDC transfer, so a wallet that scans it opens the transfer on the right network with the recipient filled in."
        source="@bluechip/ui/bluechip/deposit-card"
        usedIn={["funding"]}
      >
        <StateSwitch
          states={[
            {
              label: "On the page",
              render: () => (
                <InContext>
                  <DepositCard address={ACCOUNT_ADDRESS} paymentRequest={PAYMENT_REQUEST} />
                </InContext>
              )
            },
            {
              label: "With a title",
              render: () => (
                <InContext>
                  <DepositCard
                    address={ACCOUNT_ADDRESS}
                    paymentRequest={PAYMENT_REQUEST}
                    title="Your address on Base"
                    description="Only send USDC on Base here."
                  />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Wherever cash comes in: sign-up's last step and the Add cash dialog (flat, without its own card). Give it a title only where the page around it doesn't already say what it's for."
          props={[
            ["address", "The account's address, shown to copy."],
            ["paymentRequest", "What the QR code holds: ethereum:<USDC>@8453/transfer?address=<address>."],
            ["onAddressCopied", "Called once the address is copied."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Deposit arrived card"
        purpose="The moment cash lands while you're looking: how much came in, with confetti for a first deposit."
        source="@bluechip/ui/bluechip/deposit-arrived-card"
        usedIn={["funding"]}
      >
        <StateSwitch
          states={[
            {
              label: "Arrived",
              render: () => (
                <InContext>
                  <DepositArrivedCard amount={2000} />
                </InContext>
              )
            },
            {
              label: "First deposit",
              render: () => (
                <InContext>
                  <DepositArrivedCard amount={2000} celebrate />
                </InContext>
              )
            },
            {
              label: "With sender",
              render: () => (
                <InContext>
                  <DepositArrivedCard amount={500} from={OTHER_ADDRESS} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="In place of the deposit card once the balance read every few seconds rises above what it was when the panel opened. Deposits aren't watched in the background, so it only plays for someone looking." />
      </KitSection>

      <KitSection
        name="Address chip"
        purpose="An address on Base, shortened to its ends (or whole, wrapping) with the blue dot that says it's on Base and a copy button."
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
            },
            {
              label: "No network dot",
              render: () => (
                <InContext>
                  <AddressChip address={ACCOUNT_ADDRESS} network={false} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Short in a line of facts; whole where every character matters before sending. In running text, the web app writes shortAddress beside a quiet copy button instead."
          copy={["\"0x7a3F…B9d4\"."]}
        />
      </KitSection>

      <KitSection
        name="Add cash dialog"
        purpose="Add cash from any signed-in page: the address and QR code, checked every few seconds while it's open, the cash-arrived moment, and on paper money test USDC a tap away."
        source="@bluechip/ui/components/dialog"
        usedIn={["home", "portfolio", "stocks", "activity"]}
      >
        <StateSwitch
          states={[
            { label: "Waiting", render: () => <AddCashDialog arrived={false} paper={false} /> },
            { label: "Arrived", render: () => <AddCashDialog arrived paper={false} /> },
            { label: "Paper money", render: () => <AddCashDialog arrived={false} paper /> }
          ]}
        />
        <UsageNote
          when="Mounted once for every signed-in page and opened by each Add cash button. On paper money it says test USDC on Base Sepolia, and Get test money sits under the card."
          copy={["\"You can get $9,000 more today.\""]}
        />
      </KitSection>

      <KitSection
        name="Withdraw flow"
        purpose="Take USDC out to any address on Base: amount and address, a review of exactly what Face ID approves (and that the first withdrawal also sets up the account), then a short wait and what it did."
        source="@bluechip/ui/bluechip/passkey-button"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={WITHDRAW_STEPS.map(([label, step]) => ({
            label,
            render: () => (
              <div className="grid gap-3">
                <InContext frame="sheet">
                  <OverlayHead title="Withdraw cash" description="Send USDC from your account to an address on Base." />
                  <WithdrawBody step={step} />
                </InContext>
                <WithdrawDialog step={step} />
              </div>
            )
          }))}
        />
        <UsageNote
          when="Opened by Withdraw on the portfolio (off with no cash). The review shows the whole address, every character, before a send that can't be undone; a cancelled Face ID leaves the review open with a quiet line."
          copy={[
            "\"Only send to an address that accepts USDC on Base. Sends can't be undone.\"",
            "\"Sending $250.00\", then \"$250.00 sent\".",
            "\"Base didn't take it. Your cash is still in your account.\""
          ]}
        />
      </KitSection>

      <KitSection
        name="Money input"
        purpose="An amount of money with its limits: what's available (more is an error), the smallest and largest amounts, the line under it and Max."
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
              label: "An amount",
              render: () => (
                <InContext frame="sheet">
                  <MoneyInput
                    label="Amount"
                    currency="usdc"
                    available={CASH}
                    showMax
                    defaultValue={250}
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
          when="The withdrawal's amount, in USDC with Max. It checks the amount against its limits itself and tells onValueChange the amount and the check."
          props={[
            ["available", "Cash you can spend; more is an error."],
            ["overAvailable", "What to do about more: \"Lower the amount.\""],
            ["emptyHint", "While empty: \"You have $1,497.64 in cash.\""],
            ["currency", "usd puts a $ before; usdc the token after."]
          ]}
        />
      </KitSection>
    </>
  )
}
