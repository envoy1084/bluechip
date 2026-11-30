// The settings page as `SettingsScreen` lays it out: your account, the cards that lead to security, the audit log,
// notifications and memory, then the danger zone over every agent.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList
} from "@bluechip/ui/components/combobox"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AppScreen, SettingsRow, SettingsSection } from "../account-frames/AppScreen.tsx"
import { ConfirmDialog } from "../account-frames/ConfirmDialog.tsx"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { faceId } from "../account-frames/faceId.ts"

export const ADDRESS = "0x4f2a9c1e7b3d5f8a0c6e2b9d1f4a7c3e5b8d0f6a"

const ZONES = ["Europe/London", "Europe/Berlin", "Asia/Singapore", "America/Sao_Paulo", "Asia/Dubai"]

const zoneLabel = (zone: string) => zone.split("/")[1]?.replace("_", " ") ?? zone

/** Your time zone, searched by city (`ZoneField` with every zone). */
function TimeZoneField() {
  const [zone, setZone] = useState("Europe/London")
  return (
    <Combobox
      items={ZONES}
      value={zone}
      itemToStringLabel={zoneLabel}
      onValueChange={(picked: string | null) => picked !== null && setZone(picked)}
    >
      <ComboboxInput aria-label="Time zone" placeholder="Search by city" className="w-56" />
      <ComboboxContent>
        <ComboboxEmpty>No city matches that.</ComboboxEmpty>
        <ComboboxList>
          {(option: string) => (
            <ComboboxItem key={option} value={option}>
              {zoneLabel(option)}
              <span className="ml-auto text-label-sm text-g-500">{option.split("/")[0]}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

/** The kill switch over every agent: pause them all, or remove them all with one Face ID. */
export function DangerZone({ paused = false }: { readonly paused?: boolean }) {
  const [allPaused, setAllPaused] = useState(paused)
  return (
    <SettingsSection title="Danger zone" description="These act on every agent at once." illustration="emergency-stop">
      <SettingsRow
        title="Pause all agents"
        description={allPaused ?
          "Every agent is paused. None of them can trade until you resume them." :
          "They stop right away. Nothing is sold. Resume them any time."}
      >
        <Button
          variant={allPaused ? "secondary" : "danger"}
          size="sm"
          onClick={() =>
            setAllPaused(!allPaused)}
        >
          <Icon name={allPaused ? "play" : "pause"} size={14} />
          {allPaused ? "Resume all" : "Pause all"}
        </Button>
      </SettingsRow>
      <SettingsRow
        title="Remove all agents"
        description="They can never trade again. Your stocks and cash stay in your account."
      >
        <ConfirmDialog
          trigger={<Button variant="danger" size="sm" />}
          triggerLabel={
            <>
              <Icon name="trash" size={14} />Remove all
            </>
          }
          title="Remove all 2 agents?"
          consequence="One Face ID takes back every agent's key, so none of them can ever trade again, and deletes their automations. Your stocks and cash stay where they are."
          keepLabel="Keep them"
          action={{ _tag: "faceId", label: "Remove with Face ID", onAuthenticate: faceId }}
        />
      </SettingsRow>
    </SettingsSection>
  )
}

/** A card that leads to a page of its own. */
function LinkCard({ title, description, illustration, label }: {
  readonly title: string
  readonly description: string
  readonly illustration: "shield" | "magnifier" | "bell" | "chat"
  readonly label: string
}) {
  return (
    <SettingsSection
      title={title}
      description={description}
      illustration={illustration}
      action={<ButtonLink variant="secondary" size="sm" render={<ExampleLink />}>{label}</ButtonLink>}
    />
  )
}

export function AccountScreen({ agents = true }: { readonly agents?: boolean }) {
  const [name, setName] = useState("Maya")

  return (
    <AppScreen title="Settings">
      <SettingsSection title="Account" description="Your name, time zone and address on Base." illustration="wallet">
        <SettingsRow title="Your name" description="Optional. bluechip greets you by it.">
          <form className="flex items-center gap-2" onSubmit={(event) => event.preventDefault()}>
            <Input
              aria-label="Your name"
              value={name}
              maxLength={64}
              placeholder="Add your name"
              onChange={(event) => setName(event.target.value)}
              className="w-48"
            />
            <Button type="submit" variant="secondary" disabled={name.trim() === "Maya"}>Save</Button>
          </form>
        </SettingsRow>
        <SettingsRow title="Time zone" description="Quiet hours and the daily digest at 08:00 follow it.">
          <TimeZoneField />
        </SettingsRow>
        <SettingsRow title="Address" description="Send USDC on Base here to add cash.">
          <AddressChip address={ADDRESS} />
        </SettingsRow>
        <SettingsRow
          title="Test money"
          description="Adds test USDC to your account. It only exists on this test network."
        >
          <div className="text-right">
            <Button variant="secondary" size="sm">
              <Icon name="play" size={14} />Get $1,000 test money
            </Button>
            <p className="mt-1.5 text-caption text-g-500">You can get $9,000 more today.</p>
          </div>
        </SettingsRow>
        <SettingsRow
          title="Sign out"
          description="Signs this browser out. Your agents keep working inside their limits."
        >
          <Button variant="danger" size="sm">
            <Icon name="logout" size={14} />Sign out
          </Button>
        </SettingsRow>
      </SettingsSection>
      <LinkCard
        title="Security"
        description="Your passkeys, a recovery key for when you lose them all, and the devices signed in."
        illustration="shield"
        label="Security settings"
      />
      <LinkCard
        title="Audit log"
        description="Everything that happened to your account, yours to search and download."
        illustration="magnifier"
        label="Open the audit log"
      />
      <LinkCard
        title="Notifications"
        description="What bluechip tells you, in the app, as push and in Telegram."
        illustration="bell"
        label="Notification settings"
      />
      <LinkCard
        title="Memory"
        description="What the assistant knows about you, yours to see and delete."
        illustration="chat"
        label="See memories"
      />
      {agents ? <DangerZone /> : null}
    </AppScreen>
  )
}
