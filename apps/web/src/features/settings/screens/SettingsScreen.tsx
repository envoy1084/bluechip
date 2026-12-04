import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow as Row, SettingsSection as Section } from "@bluechip/ui/layout/settings-section"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { useForm } from "@tanstack/react-form"
import { Link, useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useState } from "react"
import { meAtom } from "../../../atoms/account.ts"
import { nameDialogAtom } from "../../../atoms/nameDialog.ts"
import { myNameAtom } from "../../../atoms/names.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { usePauseAll } from "../../../hooks/usePauseAll.ts"
import { resetAnalytics } from "../../../lib/analytics.ts"
import { accountReactivityKey } from "../../../lib/api/client.ts"
import { nameAvatarUrl } from "../../../lib/nameAvatar.ts"
import { setDisplayNameAtom, signOutAtom } from "../atoms/settings.ts"
import { AssistantModelRow } from "../components/AssistantModelRow.tsx"
import { RemoveAllAgents } from "../components/RemoveAllAgents.tsx"
import { TestMoneyRow } from "../components/TestMoneyRow.tsx"
import { TimeZoneRow } from "../components/TimeZoneRow.tsx"

export function SettingsScreen() {
  const openName = useAtomSet(nameDialogAtom)
  const me = useAtomValue(meAtom)
  const signOut = useAtomSet(signOutAtom, { mode: "promise" })
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  if (!AsyncResult.isSuccess(me)) return null
  const { account } = me.value
  return (
    <AppPage title="Settings">
      <Section title="Account" description="Your display name, time zone and address on Base." illustration="wallet">
        <NameRow saved={me.value.user.displayName} />
        <TimeZoneRow saved={me.value.user.timeZone} />
        <AssistantModelRow />
        <Row title="Address" description="Your account on Base. People can send to your name or your address.">
          <div className="flex max-w-full min-w-0 items-center gap-2">
            <AccountIdentity address={account.address} />
            {/* Your name under bchip.eth: claim it, or change, release and your public profile. */}
            <Button variant="secondary" size="icon" aria-label="Your name" onClick={() => openName(true)}>
              <Icon name="user" />
            </Button>
          </div>
        </Row>
        <TestMoneyRow />
        <Row
          title="Sign out"
          description="Signs this browser out. Your agents keep working inside their limits."
        >
          <Button
            variant="danger"
            size="sm"
            loading={signingOut}
            onClick={async () => {
              setSigningOut(true)
              await signOut({ reactivityKeys: [accountReactivityKey] }).finally(() => setSigningOut(false))
              resetAnalytics()
              await navigate({ to: "/welcome" })
            }}
          >
            <Icon name="logout" size={14} />Sign out
          </Button>
        </Row>
      </Section>
      <Section
        title="Your plan"
        description="What's included, what you've used, and gas."
        illustration="tally"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/plan" />}>
            See your plan
          </ButtonLink>
        }
      />
      <Section
        title="Security"
        description="Passkeys, recovery and signed-in devices."
        illustration="shield"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/security" />}>
            Security settings
          </ButtonLink>
        }
      />
      <Section
        title="Audit log"
        description="Everything that happened to your account, yours to search and download."
        illustration="magnifier"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/audit" />}>
            Open the audit log
          </ButtonLink>
        }
      />
      <Section
        title="Exports"
        description="Your trades, money in and out, realised profit for a tax year, or the audit log, as a file."
        illustration="receipt"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/exports" />}>
            Exports
          </ButtonLink>
        }
      />
      <Section
        title="Notifications"
        description="What bluechip tells you, in the app, as push and in Telegram."
        illustration="bell"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/notifications" />}>
            Notification settings
          </ButtonLink>
        }
      />
      <Section
        title="Memory"
        description="What the assistant knows about you, yours to see and delete."
        illustration="chat"
        action={
          <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/memories" />}>
            See memories
          </ButtonLink>
        }
      />
      <AgentsSection />
    </AppPage>
  )
}

/** The kill switch over every agent, once there is one to pause: pause them all, or remove them all with Face ID. */
function AgentsSection() {
  const { shown, allPaused, busy, failed, toggle } = usePauseAll()
  // Removing every agent leaves none to show the section for: it stays while that dialog says how it went.
  const [removing, setRemoving] = useState(false)
  if (!shown && !removing) return null

  return (
    <Section title="Danger zone" description="These act on every agent at once." illustration="emergency-stop">
      <Row
        title="Pause all agents"
        description={failed ?
          "We couldn't reach bluechip just now. Try again." :
          allPaused ?
          "Every agent is paused. None of them can trade until you resume them." :
          "They stop right away. Nothing is sold. Resume them any time."}
      >
        <Button variant={allPaused ? "secondary" : "danger"} size="sm" loading={busy} onClick={() => void toggle()}>
          <Icon name={allPaused ? "play" : "pause"} size={14} />
          {allPaused ? "Resume all" : "Pause all"}
        </Button>
      </Row>
      <RemoveAllAgents onOpenChange={setRemoving} />
    </Section>
  )
}

// The name as `POST /account/display-name` takes it, checked on what was typed: trimmed, at most 64 characters.
const TypedName = Schema.Trim.check(Schema.isMaxLength(64, { message: "Keep it to 64 characters." }))

const NameForm = Schema.toStandardSchemaV1(Schema.Struct({ name: TypedName }))

/** The optional display name bluechip greets you by; saved when it changes. */
function NameRow({ saved }: Readonly<{ saved: string | null }>) {
  const setDisplayName = useAtomSet(setDisplayNameAtom, { mode: "promise" })
  const [failed, setFailed] = useState(false)
  const form = useForm({
    defaultValues: { name: saved ?? "" },
    validators: { onChange: NameForm },
    onSubmit: async ({ value, formApi }) => {
      const name = value.name.trim()
      setFailed(false)
      await setDisplayName({
        payload: { displayName: name === "" ? null : name },
        reactivityKeys: [accountReactivityKey]
      }).then(() => formApi.reset({ name }), () => setFailed(true))
    }
  })
  const errors = useFieldErrors(form)

  return (
    <Row
      title="Display name"
      description={errors["name"] ??
        (failed ? "We couldn't save your display name. Try again." : "Optional. bluechip greets you by it.")}
    >
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="name">
          {(field) => (
            <Input
              aria-label="Display name"
              aria-invalid={errors["name"] === undefined ? undefined : true}
              value={field.state.value}
              maxLength={64}
              placeholder="Add your name"
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              className="w-48"
            />
          )}
        </form.Field>
        <form.Subscribe
          selector={(state) => ({
            changed: state.values.name.trim() !== (saved ?? ""),
            submitting: state.isSubmitting,
            valid: state.canSubmit
          })}
        >
          {({ changed, submitting, valid }) => (
            <Button type="submit" variant="secondary" disabled={!changed || !valid} loading={submitting}>Save</Button>
          )}
        </form.Subscribe>
      </form>
    </Row>
  )
}

/** Your name with its copy menu (name or address) once read, the address while there's none; a shimmer until known. */
function AccountIdentity({ address }: Readonly<{ address: string }>) {
  const mine = useAtomValue(myNameAtom)
  if (AsyncResult.isInitial(mine)) return <NameBadge state="loading" />
  const name = AsyncResult.isSuccess(mine) ? mine.value?.name : undefined
  return name === undefined ?
    <AddressChip address={address} /> :
    <NameBadge name={name} address={address} avatar={nameAvatarUrl(name)} copy="menu" className="min-w-0" />
}
