// The notification settings page's cards: Telegram, push on each device, quiet hours, and every kind with a switch
// per channel (`components/settings/` in the web's notifications feature).
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Switch } from "@bluechip/ui/components/switch"
import { TimePicker } from "@bluechip/ui/components/time-picker"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useState } from "react"
import { ExampleLink } from "../account-frames/ExampleLink.tsx"
import { type Channel, CHANNEL_LABELS, type KindExample, SECTIONS } from "./examples.ts"

export type TelegramState = "unlinked" | "code" | "linked"

export type PushState = "on" | "off" | "blocked" | "unsupported"

const COLUMNS: ReadonlyArray<Channel> = ["inApp", "push", "telegram"]

// Each switch takes a 44 px tap around it, so the columns are easy to hit on a phone.
const HIT_AREA = "after:absolute after:-inset-x-[3px] after:-inset-y-[11px] after:content-['']"

/** The linked chats, and linking one with a one-time code sent to bluechip's bot: Link, the code, then linked. */
export function TelegramCard({ state }: { readonly state: TelegramState }) {
  const [step, setStep] = useState(state)

  return (
    <SettingsSection
      title="Telegram"
      description="The same assistant and your notifications, in Telegram. Nothing is signed there."
      illustration="plane"
    >
      {step === "linked" ?
        (
          <SettingsRow title="Telegram (Maya)" description="Linked on 21 Nov 2026.">
            <Button variant="secondary" size="sm" onClick={() => setStep("unlinked")}>Unlink</Button>
          </SettingsRow>
        ) :
        null}
      {step === "code" ?
        (
          <div className="grid gap-3 py-4">
            <p className="text-[13.5px] text-g-600">
              Open bluechip's bot and tap Start. The link works once, for 10 minutes.
            </p>
            <ButtonLink size="sm" className="justify-self-start" render={<ExampleLink />}>
              <Icon name="arrow-up-right" size={14} />Open Telegram
            </ButtonLink>
            <p className="text-[13px] text-g-500">On another device? Send @bluechip_bot this message:</p>
            <span className="flex items-center gap-2 justify-self-start">
              <span className="rounded-md bg-g-50 px-3 py-2 font-mono text-[15px] font-semibold tracking-[0.08em] shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]">
                /start K7QX-2MPD
              </span>
              <CopyButton text="/start K7QX-2MPD" what="the message" size="md" />
            </span>
            <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setStep("linked")}>
              Done
            </Button>
          </div>
        ) :
        (
          <SettingsRow
            title={step === "linked" ? "Link another chat" : "Link Telegram"}
            description="Open bluechip's bot in Telegram and tap Start."
          >
            <Button variant="secondary" size="sm" onClick={() => setStep("code")}>
              <Icon name="link" size={14} />Link Telegram
            </Button>
          </SettingsRow>
        )}
    </SettingsSection>
  )
}

const PUSH_SAID: Readonly<Record<PushState, string>> = {
  unsupported: "This browser can't show push. On iPhone, add bluechip to your Home Screen first.",
  blocked: "Blocked for bluechip. Allow notifications in your browser's site settings.",
  off: "Off on this device.",
  on: "On, even with bluechip closed."
}

/** Push, device by device: this browser's opt-in, and the other devices that opted in. */
export function PushCard({ state }: { readonly state: PushState }) {
  const [on, setOn] = useState(state === "on")
  const [other, setOther] = useState(true)

  return (
    <SettingsSection title="Push notifications" description="Each device opts in on its own." illustration="phone">
      <SettingsRow
        title="This device"
        description={PUSH_SAID[state === "on" || state === "off" ? (on ? "on" : "off") : state]}
      >
        <Switch
          checked={on}
          disabled={state === "blocked" || state === "unsupported"}
          aria-label="Push on this device"
          onCheckedChange={setOn}
        />
      </SettingsRow>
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
      description="Push and Telegram wait until they end. Security notifications never wait."
      illustration="moon"
    >
      <SettingsRow
        title="Quiet hours"
        description={on ? "In London time." : "Off: everything goes out when it happens."}
      >
        <Switch checked={on} aria-label="Quiet hours" onCheckedChange={setOn} />
      </SettingsRow>
      {on ?
        (
          <SettingsRow title="From and to">
            <div className="flex flex-wrap items-center gap-2">
              <TimePicker
                size="sm"
                value={from}
                onValueChange={setFrom}
                aria-label="Quiet from"
                className="w-[132px]"
              />
              <span className="text-g-500">to</span>
              <TimePicker
                size="sm"
                value={to}
                onValueChange={setTo}
                aria-label="Quiet until"
                className="w-[132px]"
              />
            </div>
          </SettingsRow>
        ) :
        null}
    </SettingsSection>
  )
}

/** One kind: its words, a switch per channel (In app always on, a locked kind on everywhere), and the digest. */
function KindRow({ kind }: { readonly kind: KindExample }) {
  const [on, setOn] = useState<ReadonlyArray<Channel>>(kind.on)
  const [digest, setDigest] = useState(kind.digest === true)

  return (
    <SettingsRow
      title={kind.label}
      description={kind.locked === true ?
        undefined :
        kind.digest === undefined ?
        kind.description :
        (
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {kind.description}
            <span className="inline-flex items-center gap-1.5 text-g-600">
              <Switch
                checked={digest}
                className={HIT_AREA}
                aria-label={`${kind.label}: only in the morning digest`}
                onCheckedChange={setDigest}
              />
              Only in the morning digest
            </span>
          </span>
        )}
    >
      <div className="flex gap-4">
        {COLUMNS.map((channel) => (
          <span key={channel} className="grid w-[52px] justify-items-center gap-1">
            <span className="text-caption-sm text-g-500 sm:hidden">{CHANNEL_LABELS[channel]}</span>
            <Switch
              checked={on.includes(channel)}
              className={HIT_AREA}
              disabled={kind.locked === true || channel === "inApp" || !kind.channels.includes(channel)}
              aria-label={`${kind.label}: ${CHANNEL_LABELS[channel]}`}
              onCheckedChange={(next) => setOn(next ? [...on, channel] : on.filter((each) => each !== channel))}
            />
          </span>
        ))}
      </div>
    </SettingsRow>
  )
}

/** Every kind, section by section, with the channels' names over the switches. */
export function KindRules({ only }: { readonly only?: number }) {
  const sections = only === undefined ? SECTIONS : SECTIONS.slice(0, only)
  return sections.map((section) => (
    <SettingsSection
      key={section.title}
      title={section.title}
      description={section.description}
      illustration={section.illustration}
      action={
        <div aria-hidden className="hidden gap-4 text-caption-sm font-medium text-g-500 sm:flex">
          {COLUMNS.map((channel) => (
            <span key={channel} className="w-[52px] text-center">{CHANNEL_LABELS[channel]}</span>
          ))}
        </div>
      }
    >
      {section.kinds.map((kind) => <KindRow key={kind.label} kind={kind} />)}
    </SettingsSection>
  ))
}
