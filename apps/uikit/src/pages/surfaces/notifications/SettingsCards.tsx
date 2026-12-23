// The notification settings page's cards: Telegram, push on each device, quiet hours, and every kind with a switch
// per channel (`components/settings/` in the web's notifications feature).
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { TimeField } from "@bluechip/ui/components/fields/time-field"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Switch } from "@bluechip/ui/components/switch"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { type Channel, CHANNEL_LABELS, type KindExample, SECTIONS } from "./examples.ts"

export type TelegramState = "loading" | "unlinked" | "linked" | "failed"

export type PushState = "on" | "off" | "blocked" | "unsupported" | "unavailable" | "failed"

const COLUMNS: ReadonlyArray<Channel> = ["inApp", "push", "telegram"]

// Each switch takes a 44 px tap around it, so the columns are easy to hit on a phone.
const HIT_AREA = "after:absolute after:-inset-x-[3px] after:-inset-y-[11px] after:content-['']"

/** The linked chats, and linking one with a one-time code sent to bluechip's bot: Link, the code, then linked. */
export function TelegramCard({ state }: { readonly state: TelegramState }) {
  const [linked, setLinked] = useState(state === "linked")
  const [code, setCode] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <SettingsSection
      title="Telegram"
      description="The assistant and your notifications, in Telegram."
      illustration="plane"
      action={state === "loading" ?
        <SkeletonBlock className="h-[30px] w-[130px] rounded-sm" /> :
        code ?
        undefined :
        (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => state === "failed" && !failed ? setFailed(true) : setCode(true)}
          >
            <Icon name="link" size={14} />
            {linked ? "Link another chat" : "Link Telegram"}
          </Button>
        )}
    >
      {linked ?
        (
          <SettingsRow title="Telegram (Maya)" description="Linked on 21 Nov 2026.">
            <Button variant="secondary" size="sm" onClick={() => setLinked(false)}>Unlink</Button>
          </SettingsRow>
        ) :
        null}
      {failed && !code ?
        <p role="alert" className="py-3.5 text-[13px] text-g-600">We couldn't reach bluechip just now. Try again.</p> :
        null}
      {code ?
        (
          <div className="grid gap-3 py-4">
            <p className="text-[13.5px] text-g-600">
              Open bluechip's bot and tap Start: this chat links itself. The link works once, for 10 minutes.
            </p>
            <ButtonLink size="sm" className="justify-self-start" render={<ExampleLink />}>
              <Icon name="arrow-up-right" size={14} />Open Telegram
            </ButtonLink>
            <p className="text-[13px] text-g-500">
              Telegram on another device? Send @bluechip_markets_bot this message:
            </p>
            <span className="flex items-center gap-2 justify-self-start">
              <span className="rounded-md bg-g-50 px-3 py-2 font-mono text-[15px] font-semibold tracking-[0.08em] shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]">
                /start K7QX-2MPD
              </span>
              <CopyButton text="/start K7QX-2MPD" what="the message" size="md" />
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                setCode(false)
                setLinked(true)
              }}
            >
              Done
            </Button>
          </div>
        ) :
        null}
    </SettingsSection>
  )
}

const PUSH_SAID: Readonly<Record<PushState, string>> = {
  unsupported: "This browser can't show them. On iPhone, add bluechip to your Home Screen.",
  unavailable: "Not set up on this server yet.",
  blocked: "Blocked for bluechip in your browser's site settings.",
  off: "Each device opts in on its own.",
  on: "On for this device, even with bluechip closed.",
  failed: "That didn't work. Nothing changed, so try again."
}

/** Push, device by device: this browser's switch beside the title, then the other devices that opted in. */
export function PushCard({ state }: { readonly state: PushState }) {
  const [on, setOn] = useState(state === "on")
  const [other, setOther] = useState(true)
  const changeable = state === "on" || state === "off" || state === "failed"
  const said = state === "on" || state === "off" ? (on ? "on" : "off") : state

  return (
    <SettingsSection
      title="Push notifications"
      description={PUSH_SAID[said]}
      illustration="phone"
      action={
        <Switch
          checked={on}
          disabled={!changeable}
          aria-label="Push on this device"
          onCheckedChange={setOn}
        />
      }
    >
      {other ?
        (
          <SettingsRow title="Safari on iPhone" description="Gets push notifications.">
            <Button variant="ghost" size="sm" onClick={() => setOther(false)}>Remove</Button>
          </SettingsRow>
        ) :
        null}
    </SettingsSection>
  )
}

/** Quiet hours: push and Telegram wait until they end, in your time zone. */
export function QuietHoursCard({ initiallyOn = true }: { readonly initiallyOn?: boolean }) {
  const [on, setOn] = useState(initiallyOn)
  const [from, setFrom] = useState("22:00")
  const [to, setTo] = useState("07:00")

  return (
    <SettingsSection
      title="Quiet hours"
      description="Push and Telegram wait. Security notifications never do."
      illustration="moon"
      action={<Switch checked={on} aria-label="Quiet hours" onCheckedChange={setOn} />}
    >
      {on ?
        (
          <SettingsRow title="From and to" description="In London time.">
            <div className="flex items-center gap-2">
              <TimeField label="Quiet from" labelHidden value={from} onChange={setFrom} />
              <span className="text-g-500">to</span>
              <TimeField label="Quiet until" labelHidden value={to} onChange={setTo} />
            </div>
          </SettingsRow>
        ) :
        null}
    </SettingsSection>
  )
}

/**
 * One kind's channels (In app always on); `labelled` names each switch above it, where the card has no columns of its
 * own (the digest's).
 */
function KindRow({ kind, labelled }: { readonly kind: KindExample; readonly labelled: boolean }) {
  const [on, setOn] = useState<ReadonlyArray<Channel>>(kind.on)

  return (
    <SettingsRow title={kind.label} description={labelled ? undefined : kind.description}>
      <div className="flex gap-4">
        {COLUMNS.map((channel) => (
          <span key={channel} className="grid w-[52px] justify-items-center gap-1">
            <span className={cn("text-caption-sm text-g-500", !labelled && "sm:hidden")}>
              {CHANNEL_LABELS[channel]}
            </span>
            <Switch
              checked={on.includes(channel)}
              className={HIT_AREA}
              disabled={channel === "inApp" || !kind.channels.includes(channel)}
              aria-label={`${kind.label}: ${CHANNEL_LABELS[channel]}`}
              onCheckedChange={(next) => setOn(next ? [...on, channel] : on.filter((each) => each !== channel))}
            />
          </span>
        ))}
      </div>
    </SettingsRow>
  )
}

/** A kind that can wait for the digest: on, it arrives in the morning's message instead of on its own. */
function DigestRow({ kind }: { readonly kind: KindExample }) {
  const [digest, setDigest] = useState(kind.digest === true)

  return (
    <SettingsRow title={kind.label}>
      <Switch
        checked={digest}
        className={HIT_AREA}
        aria-label={`${kind.label}: in the daily digest`}
        onCheckedChange={setDigest}
      />
    </SettingsRow>
  )
}

function ChannelColumns() {
  return (
    <div aria-hidden className="hidden gap-4 text-caption-sm font-medium text-g-500 sm:flex">
      {COLUMNS.map((channel) => <span key={channel} className="w-[52px] text-center">{CHANNEL_LABELS[channel]}</span>)}
    </div>
  )
}

/** Every kind, section by section; Security says it's always on and lists nothing, the digest lists what waits. */
export function KindRules({ groups }: { readonly groups?: ReadonlyArray<(typeof SECTIONS)[number]["group"]> }) {
  const sections = groups === undefined ? SECTIONS : SECTIONS.filter((section) => groups.includes(section.group))
  const digestable = SECTIONS.flatMap((section) => section.kinds).filter((kind) => kind.digest !== undefined)

  return sections.map((section) => {
    const locked = section.group === "security"
    const digest = section.group === "digest"
    return (
      <SettingsSection
        key={section.group}
        title={section.title}
        description={section.description}
        illustration={section.illustration}
        action={locked || digest ? undefined : <ChannelColumns />}
      >
        {locked ? undefined : (
          <>
            {section.kinds.map((kind) => <KindRow key={kind.label} kind={kind} labelled={digest} />)}
            {digest ? digestable.map((kind) => <DigestRow key={kind.label} kind={kind} />) : null}
          </>
        )}
      </SettingsSection>
    )
  })
}
