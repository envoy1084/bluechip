import { accountArtSeed } from "@bluechip/domain/art/Art"
import { Unavailable } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import type { AccountName } from "@bluechip/domain/names/Name"
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { NameBadge } from "@bluechip/ui/bluechip/name-badge"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow as Row, SettingsSection as Section } from "@bluechip/ui/layout/settings-section"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { myNameAtom, nameSuggestionsAtom, releaseNameAtom } from "../../../atoms/names.ts"
import { ConfirmDialog } from "../../../components/ConfirmDialog.tsx"
import { NameClaimForm } from "../../../components/NameClaimForm.tsx"
import { accountReactivityKey } from "../../../lib/api/client.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { changeAgainText, NAMES_UNAVAILABLE, RELEASE_CONSEQUENCE, releaseTitle } from "../../../lib/nameWords.ts"
import { ProfileRows } from "./ProfileRows.tsx"
import { ShownOnBaseRow } from "./ShownOnBaseRow.tsx"

/** The anchor Home's "Claim your name" leads to. */
export const NAME_SECTION_ID = "your-name"

const DESCRIPTION = "A name under bchip.eth that points to your account, so people can send to it. Optional."

/**
 * Your name under bchip.eth: the name with Copy, Change (once every 30 days: until then it says when) and Release
 * behind a confirmation, then whether Base shows it and your public profile; without one, the field to claim it.
 */
export function NameSection({ address }: Readonly<{ address: string }>) {
  const mine = useAtomValue(myNameAtom)
  const refresh = useAtomRefresh(myNameAtom)

  return (
    <div id={NAME_SECTION_ID} className="scroll-mt-20">
      <Section title="Your name" description={DESCRIPTION} illustration="certificate">
        {AsyncResult.isSuccess(mine) ?
          mine.value === null ?
            <ClaimRow /> :
            (
              <>
                <NameRow name={mine.value} address={address} />
                <ShownOnBaseRow key={mine.value.name} />
                <ProfileRows key={`profile-${mine.value.name}`} handle={mine.value.handle} />
              </>
            ) :
          AsyncResult.isFailure(mine) ?
          Option.getOrUndefined(Cause.findErrorOption(mine.cause)) instanceof Unavailable ?
            <Row title="Names can't be reached" description={NAMES_UNAVAILABLE} /> :
            <LoadProblem what="your name" onRetry={refresh} size="sm" className="my-4" /> :
          (
            <Row title="Your name">
              <NameBadge state="loading" />
            </Row>
          )}
      </Section>
    </div>
  )
}

function ClaimRow() {
  const suggestions = useAtomValue(nameSuggestionsAtom)

  return (
    <div className="py-4">
      <NameClaimForm
        suggestions={AsyncResult.isSuccess(suggestions) ? suggestions.value.handles : []}
        submitLabel="Claim"
        onClaimed={() => undefined}
      />
    </div>
  )
}

function NameRow({ name, address }: Readonly<{ name: AccountName; address: string }>) {
  const release = useAtomSet(releaseNameAtom, { mode: "promise" })
  const [changing, setChanging] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [failed, setFailed] = useState(false)
  const waiting = name.nextChangeAt !== null

  if (changing) {
    return (
      <div className="py-4">
        <NameClaimForm
          current={name.handle}
          initial={name.handle}
          submitLabel="Change"
          secondary={<Button variant="ghost" onClick={() => setChanging(false)}>Cancel</Button>}
          onClaimed={() => setChanging(false)}
        />
      </div>
    )
  }

  const releaseIt = async () => {
    setReleasing(true)
    setFailed(false)
    await release({
      payload: { requestId: RequestId.make(crypto.randomUUID()) },
      reactivityKeys: [accountReactivityKey]
    }).catch(() => setFailed(true)).finally(() => setReleasing(false))
  }

  return (
    <Row
      title={
        <span className="flex max-w-full min-w-0 items-center gap-2">
          {/* The account's butterfly, the one its name's avatar is drawn from. */}
          <AgentAvatar seed={accountArtSeed(address)} size="sm" />
          <NameBadge name={name.name} address={address} />
        </span>
      }
      description={failed ?
        "We couldn't release your name. Try again." :
        name.nextChangeAt === null ?
        "You can change it once every 30 days." :
        changeAgainText(name.nextChangeAt, localTimeZone())}
    >
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={waiting} onClick={() => setChanging(true)}>
          <Icon name="edit" size={14} />Change
        </Button>
        <ConfirmDialog
          trigger={<Button variant="danger" size="sm" loading={releasing} />}
          triggerLabel="Release"
          title={releaseTitle(name.name)}
          consequence={RELEASE_CONSEQUENCE}
          keepLabel="Keep it"
          action={{ _tag: "danger", label: "Release", onConfirm: () => void releaseIt() }}
        />
      </div>
    </Row>
  )
}
