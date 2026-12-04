import { NotFound } from "@bluechip/domain/Errors"
import type { AccountProfile } from "@bluechip/domain/names/Profile"
import { ProfileAgents, ProfileHoldings } from "@bluechip/ui/bluechip/account-profile"
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { accountProfileAtom } from "../../../atoms/names.ts"
import { ProfileFrame } from "../../../components/layout/ProfileFrame.tsx"
import { localTimeZone } from "../../../lib/localTime.ts"
import { holdingParts, sinceText } from "../model/profile.ts"

// Where it stands, as each agent's pill says it.
const AGENT_STATUS = {
  active: { label: "Active", tone: "positive" },
  paused: { label: "Paused", tone: "attention" },
  expired: { label: "Ran out", tone: "neutral" }
} as const

/**
 * An account's public face, `/u/alice`: its art and name, its bio, since when it's on bluechip, what it holds in
 * percents (when it shows that), its public agents, and Send money to its name. Never dollars.
 */
export function AccountProfileScreen({ handle }: Readonly<{ handle: string }>) {
  const profile = useAtomValue(accountProfileAtom(handle))
  const refresh = useAtomRefresh(accountProfileAtom(handle))

  if (AsyncResult.isFailure(profile)) {
    const missing = Option.getOrUndefined(Cause.findErrorOption(profile.cause)) instanceof NotFound
    return (
      <ProfileFrame>
        {missing ?
          (
            <IllustratedEmpty illustration="magnifier" title="No public profile here">
              Either nobody has this name, or its owner keeps their profile private.
            </IllustratedEmpty>
          ) :
          <LoadProblem what="this profile" onRetry={refresh} variant="card" />}
      </ProfileFrame>
    )
  }

  if (!AsyncResult.isSuccess(profile)) {
    return (
      <ProfileFrame>
        <ProfileHeader state="loading" />
        <ProfileAgents state="loading" renderLink={() => null} />
      </ProfileFrame>
    )
  }

  return <Profile profile={profile.value} />
}

function Profile({ profile }: Readonly<{ profile: AccountProfile }>) {
  const link = typeof location === "undefined" ? `/u/${profile.handle}` : `${location.origin}/u/${profile.handle}`

  return (
    <ProfileFrame>
      <ProfileHeader
        header={profile.header}
        avatar={profile.avatar}
        title={<EnsName name={profile.name} parentClassName="text-g-400" />}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <AddressChip address={profile.account} />
            <span>{sinceText(DateTime.toDateUtc(profile.since), localTimeZone())}</span>
          </span>
        }
        aside={
          <span className="flex items-center gap-2">
            <CopyButton text={link} what="the link to this profile" />
            {/* Signed out, the app's frame sends the visitor to sign in or up, then on to Withdraw. */}
            <ButtonLink size="sm" render={<Link to="/portfolio" search={{ withdrawTo: profile.name }} />}>
              <Icon name="send" size={14} />Send money
            </ButtonLink>
          </span>
        }
      >
        {profile.bio === null ? null : <p className="max-w-[60ch] text-body text-pretty text-g-700">{profile.bio}</p>}
      </ProfileHeader>

      {profile.allocation === null || profile.allocation.length === 0 ?
        null :
        (
          <section aria-labelledby="holds" className="grid gap-3">
            <h2 id="holds" className="text-[19px] font-semibold tracking-[-0.025em]">What it holds</h2>
            <ProfileHoldings parts={holdingParts(profile.allocation)} />
          </section>
        )}

      <section aria-labelledby="agents" className="grid gap-3">
        <h2 id="agents" className="text-[19px] font-semibold tracking-[-0.025em]">Public agents</h2>
        <ProfileAgents
          agents={profile.agents.map((agent) => ({
            name: agent.name,
            fullName: `${agent.label}.bchip.eth`,
            art: <img src={agent.avatar} alt="" className="size-full [image-rendering:pixelated]" />,
            status: AGENT_STATUS[agent.status],
            verified: agent.verified,
            listed: agent.listed
          }))}
          renderLink={(agent, children) => (
            <Link
              to="/agent/$label"
              params={{ label: agent.fullName.slice(0, -".bchip.eth".length) }}
              className="block rounded-xl"
            >
              {children}
            </Link>
          )}
          empty={<p className="text-body-sm text-g-500">No public agents yet.</p>}
        />
      </section>
    </ProfileFrame>
  )
}
