import { MoneyInput } from "@bluechip/ui/bluechip/money-input"
import { Input } from "@bluechip/ui/components/input"
import { InputGroup, InputGroupInput, InputGroupText } from "@bluechip/ui/components/input-group"
import { InputOTP, InputOTPSeparator, InputOTPSlot } from "@bluechip/ui/components/input-otp"
import { Kbd } from "@bluechip/ui/components/kbd"
import { Textarea } from "@bluechip/ui/components/textarea"
import { Icon } from "@bluechip/ui/icons/icon"
import { type ComponentProps, useId, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const label = "text-[13.5px] font-medium text-g-700"

export function InputSection() {
  const id = useId()

  return (
    <KitSection
      name="Input"
      purpose="One line of text: a name, an address on Base. Always under a label you can see."
      source="@bluechip/ui/components/input"
      usedIn={["agents", "audit", "automations", "funding", "settings"]}
    >
      <InContext frame="sheet">
        <div className="grid gap-1.5">
          <label htmlFor={id} className={label}>To this address on Base</label>
          <Input id={id} placeholder="0x…" autoComplete="off" spellCheck={false} className="font-mono" />
          <span className="text-label-sm text-g-500">Only send to an address that takes USDC on Base.</span>
        </div>
      </InContext>
      <StateSwitch
        states={[
          { label: "Empty", render: () => <InputState placeholder="Add your name" /> },
          { label: "Filled", render: () => <InputState defaultValue="Alex Rivera" /> },
          {
            label: "Error",
            render: () => <InputState defaultValue="0x12ab" invalid problem="That isn't an address on Base." />
          },
          { label: "Disabled", render: () => <InputState defaultValue="Alex Rivera" disabled /> },
          { label: "Read-only", render: () => <InputState defaultValue="0x12ab…9f3e" readOnly /> }
        ]}
      />
      <StateSwitch
        label="Size"
        states={(["sm", "md", "lg"] as const).map((size) => ({
          label: size,
          render: () => (
            <InContext frame="sheet">
              <Input size={size} aria-label={`Name, ${size}`} placeholder="Add your name" />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Free text that isn't money. Amounts are a MoneyInput, a number with a unit an InputGroup, a choice a Select."
        props={[
          ["size", "sm (32 px, toolbars), md (38 px, default), lg (46 px)."],
          ["aria-invalid", "Turns the edge red; say why under it in a sentence."]
        ]}
        copy={[
          "A label above, a placeholder only as an example (“0x…”, “Add your name”).",
          "Errors say what's wrong and how to fix it, never “Invalid input”."
        ]}
      />
    </KitSection>
  )
}

function InputState(
  { problem, invalid = false, ...props }:
    & { readonly problem?: string; readonly invalid?: boolean }
    & Pick<ComponentProps<typeof Input>, "placeholder" | "defaultValue" | "disabled" | "readOnly">
) {
  return (
    <InContext frame="sheet">
      <label className="grid gap-1.5">
        <span className={label}>Your name</span>
        <Input {...props} {...(invalid ? { "aria-invalid": true } : {})} />
        {problem === undefined ? null : <span className="text-label-sm font-medium text-loss">{problem}</span>}
      </label>
    </InContext>
  )
}

export function InputGroupSection() {
  return (
    <KitSection
      name="Input group"
      purpose="An input with what sits around it: a search icon, a $ before a price, a shortcut. The whole group takes the focus ring."
      source="@bluechip/ui/components/input-group"
      usedIn={["agents", "assistant", "audit", "shared fields"]}
    >
      <InContext className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <InputGroup className="h-[34px] min-w-0 flex-1 bg-white sm:max-w-[260px]">
            <Icon name="search" size={15} />
            <InputGroupInput
              type="search"
              placeholder="Search by name or stock"
              aria-label="Search agents"
              autoComplete="off"
            />
            <Kbd className="mr-1">/</Kbd>
          </InputGroup>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 shadow-e1">
          <span className={label}>Sell Tesla under</span>
          <InputGroup size="sm" className="w-[120px] shrink-0 font-semibold">
            <InputGroupText>$</InputGroupText>
            <InputGroupInput
              aria-label="Tesla floor"
              inputMode="decimal"
              defaultValue="300.00"
              className="text-right tabular-nums"
            />
          </InputGroup>
        </div>
      </InContext>
      <UsageNote
        when="Search fields and numbers with a unit. A money amount with a balance, Max and checks is a MoneyInput."
        props={[
          ["size", "sm or md, like Input."],
          ["InputGroupText", "A unit or a prefix ($, %, per day)."],
          ["InputGroupToken, InputGroupButton", "A token chip (USDC) or a small button inside the edge."]
        ]}
        copy={["Search placeholders say what you can search by: “Search by name or stock”."]}
      />
    </KitSection>
  )
}

export function MoneyInputSection() {
  return (
    <KitSection
      name="Money input"
      purpose="An amount of money, checked as you type against your cash, the smallest trade and an agent's limits."
      source="@bluechip/ui/bluechip/money-input"
      usedIn={["funding"]}
    >
      <InContext frame="sheet">
        <MoneyInput
          label="Amount"
          currency="usdc"
          available={1240.5}
          showMax
          emptyHint="You have $1,240.50 in cash."
          overAvailable="Lower the amount."
        />
      </InContext>
      <StateSwitch
        states={[
          {
            label: "Empty",
            render: () => (
              <InContext frame="sheet">
                <MoneyInput label="Buy Nvidia with" available={1240.5} quickAmounts={[25, 50, 100]} />
              </InContext>
            )
          },
          {
            label: "Fine",
            render: () => (
              <InContext frame="sheet">
                <MoneyInput label="Buy Nvidia with" available={1240.5} defaultValue={50} hint="About 0.28 shares" />
              </InContext>
            )
          },
          {
            label: "Needs approval",
            render: () => (
              <InContext frame="sheet">
                <MoneyInput label="Tech picker may spend" approvalAbove={100} defaultValue={150} />
              </InContext>
            )
          },
          {
            label: "Over your cash",
            render: () => (
              <InContext frame="sheet">
                <MoneyInput label="Buy Nvidia with" available={1240.5} defaultValue={2000} />
              </InContext>
            )
          },
          {
            label: "Off",
            render: () => (
              <InContext frame="sheet">
                <MoneyInput
                  label="Buy Nvidia with"
                  disabled
                  disabledReason="Buying opens Monday at 09:30 New York time."
                />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Every amount of dollars or USDC you type: a buy, a withdrawal, an agent's budget."
        props={[
          ["currency", "usd puts $ before the amount; usdc puts the USDC token after it."],
          [
            "available, min, max, approvalAbove",
            "The checks, said in that order: too small, more than your cash, over the limit, then over approval (a warning)."
          ],
          ["showMax, quickAmounts", "Fill from your cash, or one-tap amounts."],
          ["disabled, disabledReason", "Off, with why in a sentence."]
        ]}
        copy={["“You have $1,240.50 in cash.” with what to do next: “Lower the amount.”"]}
      />
    </KitSection>
  )
}

export function TextareaSection() {
  const id = useId()

  return (
    <KitSection
      name="Textarea"
      purpose="Several lines of text that grow as you type, with a count when there's a limit. Not used in the web app yet: the assistant's composer is its own."
      source="@bluechip/ui/components/textarea"
      usedIn={[]}
    >
      <InContext frame="sheet">
        <div className="grid gap-1.5">
          <label htmlFor={id} className={label}>Why you're changing its limits</label>
          <Textarea
            id={id}
            rows={2}
            limit={280}
            placeholder="e.g. Nvidia is a bigger part of my plan now."
            defaultValue="I want it to buy a little more Nvidia each week."
          />
        </div>
      </InContext>
      <UsageNote
        when="Notes and reasons longer than a line. Chat with the assistant uses its composer."
        props={[["limit", "Shows a live count and turns red past it."], ["hint", "A line under the field."]]}
      />
    </KitSection>
  )
}

export function InputOTPSection() {
  const [code, setCode] = useState("")

  return (
    <KitSection
      name="Input OTP"
      purpose="A one-time code, a digit per slot; pasting fills every slot. Not used in the web app yet: sign-in is a passkey."
      source="@bluechip/ui/components/input-otp"
      usedIn={[]}
    >
      <InContext frame="sheet" className="grid justify-items-center gap-2 text-center">
        <span className="text-body-sm text-g-600">Enter the code from Telegram</span>
        <InputOTP length={6} value={code} onValueChange={setCode} aria-label="Code">
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <span key={slot} className="contents">
              {slot === 3 && <InputOTPSeparator />}
              <InputOTPSlot />
            </span>
          ))}
        </InputOTP>
        <span className="text-label-sm text-g-500">
          {code.length < 6 ? `${6 - code.length} to go` : "Checking the code"}
        </span>
      </InContext>
      <UsageNote
        when="Only for a short code sent somewhere else. Never for passwords: bluechip has none."
        props={[["length", "How many slots."], ["value / onValueChange", "The code as a string."]]}
      />
    </KitSection>
  )
}
