// The settings page's Account card and the cards that lead on to a page (`features/settings/screens/
// SettingsScreen.tsx`). The time zone's field is the web's own (`ZoneField`), shown here as a plain select. Every name
// and address is an example.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import type { IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { NameDialog } from "./NameDialog.tsx"

const ADDRESS = "0x7a3F9c2E41b8D06f5A1e9C3b27D84f0E6c5AB9d4"

const ZONES = [
  { value: "Europe/London", label: "London" },
  { value: "America/New_York", label: "New York" },
  { value: "Asia/Kolkata", label: "Kolkata" }
]

const MODELS = { standard: "Standard", small: "Quick" } as const

/** The optional display name bluechip greets you by; Save only once it changed. */
function DisplayNameRow() {
  const [saved, setSaved] = useState("Maya")
  const [typed, setTyped] = useState(saved)

  return (
    <SettingsRow title="Display name" description="Optional. bluechip greets you by it.">
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setSaved(typed.trim())
        }}
      >
        <Input
          aria-label="Display name"
          value={typed}
          maxLength={64}
          placeholder="Add your name"
          onChange={(event) => setTyped(event.target.value)}
          className="w-48"
        />
        <Button type="submit" variant="secondary" disabled={typed.trim() === saved}>Save</Button>
      </form>
    </SettingsRow>
  )
}

/**
 * The Account card: display name, time zone, the assistant's model (Plus and Pro), your address or name with the way
 * to your name, test money on paper, and Sign out.
 */
export function AccountSection(
  { plan, named, paper }: Readonly<{ plan: "free" | "plus"; named: boolean; paper: boolean }>
) {
  const [zone, setZone] = useState("Europe/London")
  const [model, setModel] = useState<keyof typeof MODELS>("standard")

  return (
    <SettingsSection
      title="Account"
      description="Your display name, time zone and address on Base."
      illustration="wallet"
    >
      <DisplayNameRow />
      <SettingsRow title="Time zone" description="Quiet hours and the daily digest at 08:00 follow it.">
        <Select items={ZONES} value={zone} onValueChange={(next) => next !== null && setZone(next)}>
          <SelectTrigger size="sm" aria-label="Time zone" className="w-auto">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ZONES.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </SettingsRow>
      {plan === "free" ? null : (
        <SettingsRow
          title="Assistant model"
          description="Standard thinks harder. Quick answers faster and spends less of the day's budget."
        >
          <Select value={model} onValueChange={(next) => next !== null && setModel(next as keyof typeof MODELS)}>
            <SelectTrigger size="sm" aria-label={`Assistant model: ${MODELS[model]}`} className="w-auto gap-1.5">
              <SelectValue>{() => MODELS[model]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="standard">Standard</SelectItem>
              <SelectItem value="small">Quick</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>
      )}
      <SettingsRow title="Address" description="Your account on Base. People can send to your name or your address.">
        <div className="flex max-w-full min-w-0 items-center gap-2">
          {named ?
            <NameBadge name="maya.bchip.eth" address={ADDRESS} copy="menu" className="min-w-0" /> :
            <AddressChip address={ADDRESS} />}
          <NameDialog state={named ? "mine" : "claim"} />
        </div>
      </SettingsRow>
      {paper ?
        (
          <SettingsRow
            title="Test money"
            description="Adds test USDC to your account. It only exists on this test network."
          >
            <div className="text-right">
              <Button variant="secondary" size="sm">
                <Icon name="play" size={14} />Get $1,000.00 test money
              </Button>
            </div>
          </SettingsRow>
        ) :
        null}
      <SettingsRow title="Sign out" description="Signs this browser out. Your agents keep working inside their limits.">
        <Button variant="danger" size="sm">
          <Icon name="logout" size={14} />Sign out
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}

const LEADS: ReadonlyArray<
  readonly [title: string, description: string, illustration: IllustrationName, action: string]
> = [
  ["Your plan", "What's included, what you've used, and gas.", "tally", "See your plan"],
  ["Security", "Passkeys, recovery and signed-in devices.", "shield", "Security settings"],
  [
    "Audit log",
    "Everything that happened to your account, yours to search and download.",
    "magnifier",
    "Open the audit log"
  ],
  [
    "Exports",
    "Your trades, money in and out, realised profit for a tax year, or the audit log, as a file.",
    "receipt",
    "Exports"
  ],
  ["Notifications", "What bluechip tells you, in the app, as push and in Telegram.", "bell", "Notification settings"],
  ["Memory", "What the assistant knows about you, yours to see and delete.", "chat", "See memories"]
]

/** The cards that lead on to a page of their own, as the settings page lists them. */
export function LeadsOn() {
  return LEADS.map(([title, description, illustration, action]) => (
    <SettingsSection
      key={title}
      title={title}
      description={description}
      illustration={illustration}
      action={<Button variant="secondary" size="sm">{action}</Button>}
    />
  ))
}
