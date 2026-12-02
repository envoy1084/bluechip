import type { KindInfo } from "@bluechip/domain/notifications/Kinds"
import type { Channel, NotificationRule } from "@bluechip/domain/notifications/Notification"
import { Switch } from "@bluechip/ui/components/switch"
import { toast } from "@bluechip/ui/components/toast"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { cn } from "@bluechip/ui/lib/cn"
import { useAtom } from "@effect/atom-react/Hooks"
import { track } from "../../../../lib/analytics.ts"
import { setRuleAtom } from "../../atoms/notifications.ts"
import { CHANNEL_LABELS, isChangeable, settingsSections, withChannel } from "../../model/notificationText.ts"

const COLUMNS: ReadonlyArray<Channel> = ["inApp", "push", "telegram"]

// Each switch takes a 44 px tap around it, so the columns are easy to hit on a phone.
const HIT_AREA = "after:absolute after:-inset-x-[3px] after:-inset-y-[11px] after:content-['']"

/**
 * Every kind of notification, section by section, with a switch per channel. Security is always on everywhere, so
 * its card says so and lists nothing. The daily digest's card says where the digest goes, then which kinds wait for it
 * instead of arriving on their own.
 */
export function KindRules({ rules }: Readonly<{ rules: ReadonlyArray<NotificationRule> }>) {
  const sections = settingsSections(rules)
  const digestable = sections.flatMap((section) => section.kinds).filter(({ info }) => info.digestable)

  return (
    <>
      {sections.map((section) => {
        const locked = section.kinds.every(({ info }) => info.locked)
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
                {section.kinds.map(({ info, rule }) => (
                  <KindRow key={info.kind} info={info} rule={rule} labelled={digest} />
                ))}
                {digest ?
                  digestable.map(({ info, rule }) => <DigestRow key={info.kind} info={info} rule={rule} />) :
                  null}
              </>
            )}
          </SettingsSection>
        )
      })}
    </>
  )
}

function ChannelColumns() {
  return (
    <div aria-hidden className="hidden gap-4 text-caption-sm font-medium text-g-500 sm:flex">
      {COLUMNS.map((channel) => <span key={channel} className="w-[52px] text-center">{CHANNEL_LABELS[channel]}</span>)}
    </div>
  )
}

// One save per kind at a time, shared by its rows (its own section's and the digest's), which wait while it's on its way.
function useSaveRule(info: KindInfo) {
  const [result, setRule] = useAtom(setRuleAtom(info.kind), { mode: "promise" })
  const save = (next: { readonly channels: ReadonlyArray<Channel>; readonly digest: boolean }) =>
    setRule(next).then(
      () => track({ _tag: "settings_changed", setting: "notification_rule" }),
      () => toast.error(`${info.label} wasn't saved`, { description: "Nothing changed. Try again." })
    )
  return { saving: result.waiting, save }
}

/**
 * A kind's channels; `labelled` names each switch above it, where the card has no columns of its own (the digest's,
 * whose header already says what it is, so the row says no more).
 */
function KindRow({ info, rule, labelled }: Readonly<{ info: KindInfo; rule: NotificationRule; labelled: boolean }>) {
  const { saving, save } = useSaveRule(info)

  return (
    <SettingsRow title={info.label} description={labelled ? undefined : info.description}>
      <div className="flex gap-4">
        {COLUMNS.map((channel) => (
          <span key={channel} className="grid w-[52px] justify-items-center gap-1">
            <span className={cn("text-caption-sm text-g-500", !labelled && "sm:hidden")}>
              {CHANNEL_LABELS[channel]}
            </span>
            <Switch
              checked={rule.channels.includes(channel)}
              className={HIT_AREA}
              disabled={saving || !isChangeable(info, channel)}
              aria-label={`${info.label}: ${CHANNEL_LABELS[channel]}`}
              onCheckedChange={(on) => save(withChannel(rule, channel, on))}
            />
          </span>
        ))}
      </div>
    </SettingsRow>
  )
}

/** A kind that can wait for the digest: on, it arrives in the morning's message instead of on its own. */
function DigestRow({ info, rule }: Readonly<{ info: KindInfo; rule: NotificationRule }>) {
  const { saving, save } = useSaveRule(info)

  return (
    <SettingsRow title={info.label}>
      <Switch
        checked={rule.digest}
        className={HIT_AREA}
        disabled={saving}
        aria-label={`${info.label}: in the daily digest`}
        onCheckedChange={(digest) => save({ channels: rule.channels, digest })}
      />
    </SettingsRow>
  )
}
