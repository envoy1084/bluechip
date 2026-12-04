// A name under bchip.eth: the field it's picked in, in each of its states, the badge it shows as, and whether Base
// shows it.
import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { NameField, type NameFieldStatus } from "@bluechip/ui/bluechip/name-field"
import { NameOnBase, type NameOnBaseStatus } from "@bluechip/ui/bluechip/name-on-base"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"

const ADDRESS = "0x7a3F9c2E41b8D06f5A1e9C3b27D84f0E6c5AB9d4"

const MESSAGES: Readonly<Record<NameFieldStatus, string | undefined>> = {
  idle: undefined,
  checking: "Checking alice.bchip.eth…",
  available: "alice.bchip.eth is free.",
  taken: "Someone has this name. Try another.",
  refused: "This one is kept for a stock, a company, a well-known person or bluechip, so no one can pass as them."
}

/** The field in one status, typing kept in place; `suggestions` as at sign-up. */
export function NameFieldExample(
  { status, initial = "alice", suggestions }: {
    readonly status: NameFieldStatus
    readonly initial?: string
    readonly suggestions?: ReadonlyArray<string>
  }
) {
  const [value, setValue] = useState(initial)
  return (
    <div className="max-w-[440px]">
      <NameField
        value={value}
        onValueChange={setValue}
        status={status}
        message={MESSAGES[status]}
        {...(suggestions === undefined ? {} : { suggestions })}
      />
    </div>
  )
}

/** The loading field, before the name and its suggestions are read. */
export function NameFieldLoading() {
  return (
    <div className="max-w-[440px]">
      <NameField state="loading" value="" onValueChange={() => undefined} status="idle" />
    </div>
  )
}

/** The badge, with the example address in its tooltip. */
export function NameBadgeExample({ state = "ready" }: { readonly state?: "ready" | "loading" }) {
  return <NameBadge name="alice.bchip.eth" address={ADDRESS} state={state} />
}

/** "Shown on Base" in one status, its Face ID pretended for a moment. */
export function NameOnBaseExample({ status }: { readonly status: NameOnBaseStatus }) {
  const [busy, setBusy] = useState(false)
  return (
    <SettingsSection>
      <NameOnBase
        status={status}
        description={DESCRIPTIONS[status]}
        busy={busy}
        onShow={() => {
          setBusy(true)
          setTimeout(() => setBusy(false), 900)
        }}
      />
    </SettingsSection>
  )
}

const DESCRIPTIONS: Readonly<Record<NameOnBaseStatus, string | undefined>> = {
  shown: "Wallets and Basescan show your account as alice.bchip.eth.",
  notShown: "Wallets and Basescan can show your account as alice.bchip.eth. It takes one Face ID.",
  unknown: "Wallets and Basescan can show your account as alice.bchip.eth. It takes one Face ID.",
  showing: "It shows as soon as Base has it, in a few seconds.",
  checking: undefined
}
