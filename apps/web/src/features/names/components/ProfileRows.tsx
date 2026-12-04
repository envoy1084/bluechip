import { RequestId } from "@bluechip/domain/Ids"
import { BIO_MAX, bioProblem, normalizeBio, ProfileRefused, type ProfileSettings } from "@bluechip/domain/names/Profile"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Switch } from "@bluechip/ui/components/switch"
import { Textarea } from "@bluechip/ui/components/textarea"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow as Row } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useId, useState } from "react"
import { profileSettingsAtom, setProfileAtom } from "../../../atoms/names.ts"
import { accountReactivityKey } from "../../../lib/api/client.ts"
import { bioProblemText, PROFILE_OFF, PROFILE_ON, profileSaveProblem } from "../model/profileWords.ts"

/**
 * Your public profile, under your name: the switch that makes `/u/<handle>` public, then, while it is, its link, your
 * bio and whether it shows what you hold in percents.
 */
export function ProfileRows({ handle }: Readonly<{ handle: string }>) {
  const settings = useAtomValue(profileSettingsAtom)
  const refresh = useAtomRefresh(profileSettingsAtom)

  if (AsyncResult.isFailure(settings)) {
    return <LoadProblem what="your public profile" onRetry={refresh} size="sm" className="my-4" />
  }
  // While it's read, the row as it will stand, its switch in shimmer, so nothing moves when it arrives.
  if (!AsyncResult.isSuccess(settings)) {
    return (
      <Row title="Public profile" description={PROFILE_OFF}>
        <SkeletonBlock className="h-[22px] w-[38px] rounded-full" />
      </Row>
    )
  }
  // Keyed by the saved bio, so the editor starts again from it when it changes elsewhere (an admin cleared it).
  return <Rows key={settings.value.bio ?? ""} handle={handle} settings={settings.value} />
}

function Rows({ handle, settings }: Readonly<{ handle: string; settings: ProfileSettings }>) {
  const save = useAtomSet(setProfileAtom, { mode: "promise" })
  const switchId = useId()
  const holdsId = useId()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [bio, setBio] = useState(settings.bio ?? "")
  const typed = normalizeBio(bio)
  const typedProblem = typed === null ? null : bioProblem(typed)
  const link = `${location.origin}/u/${handle}`

  const apply = async (next: Partial<Pick<ProfileSettings, "public" | "bio" | "allocation">>) => {
    setSaving(true)
    setProblem(null)
    await save({
      payload: {
        requestId: RequestId.make(crypto.randomUUID()),
        public: next.public ?? settings.public,
        bio: next.bio === undefined ? settings.bio : next.bio,
        allocation: next.allocation ?? settings.allocation
      },
      reactivityKeys: [accountReactivityKey]
    }).catch((error: unknown) => setProblem(profileSaveProblem(error instanceof ProfileRefused ? error.reason : null)))
      .finally(() => setSaving(false))
  }

  return (
    <>
      <Row
        title={<label htmlFor={switchId}>Public profile</label>}
        description={problem ?? (settings.public ?
          (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {PROFILE_ON}
              <Link to="/u/$handle" params={{ handle }} className="font-medium text-blue hover:underline">
                View it
              </Link>
            </span>
          ) :
          PROFILE_OFF)}
      >
        <span className="flex items-center gap-2">
          {settings.public ? <CopyButton text={link} what="the link to your profile" /> : null}
          <Switch
            id={switchId}
            checked={settings.public}
            disabled={saving}
            onCheckedChange={(on) => void apply({ public: on })}
          />
        </span>
      </Row>

      {settings.public ?
        (
          <>
            <div className="grid gap-2 py-4">
              <span className="text-label font-medium text-ink">Bio</span>
              <Textarea
                aria-label="Bio"
                value={bio}
                limit={BIO_MAX}
                placeholder="A line about how you invest"
                {...(typedProblem === null ? {} : { hint: bioProblemText(typedProblem) })}
                aria-invalid={typedProblem !== null || undefined}
                onChange={(event) => setBio(event.target.value)}
              />
              {typed === settings.bio ? null : (
                <span className="flex gap-2">
                  <Button
                    size="sm"
                    loading={saving}
                    disabled={typedProblem !== null}
                    onClick={() => void apply({ bio: typed })}
                  >
                    <Icon name="check" size={14} />Save bio
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setBio(settings.bio ?? "")}>Cancel</Button>
                </span>
              )}
            </div>
            <Row
              title={<label htmlFor={holdsId}>Show what you hold</label>}
              description="In whole percents, never dollars."
            >
              <Switch
                id={holdsId}
                checked={settings.allocation}
                disabled={saving}
                onCheckedChange={(on) => void apply({ allocation: on })}
              />
            </Row>
          </>
        ) :
        null}
    </>
  )
}
