import type { QuietHours } from "@bluechip/domain/notifications/Notification"
import { TimeField } from "@bluechip/ui/components/fields/time-field"
import { Switch } from "@bluechip/ui/components/switch"
import { toast } from "@bluechip/ui/components/toast"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { track } from "../../../../lib/analytics.ts"
import { zoneLabel } from "../../../../lib/timeZones.ts"
import { notificationKeys, setQuietHoursAtom } from "../../atoms/notifications.ts"

/** Quiet hours: push and Telegram wait until they end, in your time zone. Security notifications never wait. */
export function QuietHoursCard(
  { quietHours, timeZone }: Readonly<{ quietHours: QuietHours | null; timeZone: string | null }>
) {
  const setQuietHours = useAtomSet(setQuietHoursAtom, { mode: "promise" })
  const [saving, setSaving] = useState(false)
  const save = async (next: QuietHours | null) => {
    setSaving(true)
    await setQuietHours({ payload: { quietHours: next }, reactivityKeys: notificationKeys })
      .then(
        () => track({ _tag: "settings_changed", setting: "quiet_hours" }),
        () => toast.error("Quiet hours weren't saved", { description: "Nothing changed. Try again." })
      )
      .finally(() => setSaving(false))
  }
  const current = quietHours ?? { from: "22:00", to: "07:00" }

  return (
    <SettingsSection
      title="Quiet hours"
      description="Push and Telegram wait. Security notifications never do."
      illustration="moon"
      action={
        <Switch
          checked={quietHours !== null}
          disabled={saving}
          aria-label="Quiet hours"
          onCheckedChange={(on) => save(on ? current : null)}
        />
      }
    >
      {quietHours === null ?
        null :
        (
          <SettingsRow
            title="From and to"
            description={`In ${zoneLabel(timeZone ?? "UTC")} time.`}
          >
            <div className="flex items-center gap-2">
              <TimeField
                label="Quiet from"
                labelHidden
                value={quietHours.from}
                disabled={saving}
                onChange={(from) => from !== quietHours.from && void save({ ...quietHours, from })}
              />
              <span className="text-g-500">to</span>
              <TimeField
                label="Quiet until"
                labelHidden
                value={quietHours.to}
                disabled={saving}
                onChange={(to) => to !== quietHours.to && void save({ ...quietHours, to })}
              />
            </div>
          </SettingsRow>
        )}
    </SettingsSection>
  )
}
