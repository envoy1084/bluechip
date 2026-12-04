import { NotFound } from "@bluechip/domain/Errors"
import { anchorOf } from "@bluechip/domain/knowledge/Knowledge"
import type { AgentProfile } from "@bluechip/domain/names/AgentName"
import { AgentRules } from "@bluechip/ui/bluechip/agent-rules"
import { ChainCheck } from "@bluechip/ui/bluechip/chain-check"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { Erc8004Card } from "@bluechip/ui/bluechip/erc8004"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentProfileAtom } from "../../../atoms/names.ts"
import { ProfileFrame } from "../../../components/layout/ProfileFrame.tsx"
import { listingTokenUrl, reputationText } from "../../../lib/erc8004.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { checkSummary, lockedText, PROFILE_STATUS, profileRows } from "../model/profile.ts"

// The help article's section that walks through the check on Basescan.
const HOW_TO_CHECK = anchorOf("Your agents' names")

/**
 * An agent's public face, `/agent/momentum.alice`: its art, name and whose agent it is, where it stands, its rules and
 * Copy this agent while it's public, and the check of its name against Base with every value to repeat it on
 * Basescan. No money or trades.
 */
export function AgentProfileScreen({ label }: Readonly<{ label: string }>) {
  const profile = useAtomValue(agentProfileAtom(label))
  const refresh = useAtomRefresh(agentProfileAtom(label))

  if (AsyncResult.isFailure(profile)) {
    const missing = Option.getOrUndefined(Cause.findErrorOption(profile.cause)) instanceof NotFound
    return (
      <ProfileFrame>
        {missing ?
          (
            <IllustratedEmpty illustration="magnifier" title="No agent with this name">
              Check the name and try again. An agent's name looks like momentum.alice.bchip.eth.
            </IllustratedEmpty>
          ) :
          <LoadProblem what="this agent" onRetry={refresh} variant="card" />}
      </ProfileFrame>
    )
  }

  if (!AsyncResult.isSuccess(profile)) {
    return (
      <ProfileFrame>
        <ProfileHeader state="loading" />
        <ChainCheck state="loading" />
      </ProfileFrame>
    )
  }

  return <Profile profile={profile.value} />
}

function Profile({ profile }: Readonly<{ profile: AgentProfile }>) {
  const status = PROFILE_STATUS[profile.status]
  const locked = lockedText(profile, localTimeZone())

  return (
    <ProfileFrame>
      <ProfileHeader
        header={profile.header}
        avatar={profile.avatar}
        title={<EnsName name={profile.name} parentClassName="text-g-400" />}
        subtitle={
          <span className="flex max-w-full min-w-0 items-baseline gap-1">
            <span className="shrink-0">An agent of</span>
            {profile.accountProfile ?
              (
                <Link
                  to="/u/$handle"
                  params={{ handle: profile.accountName.slice(0, -".bchip.eth".length) }}
                  className="min-w-0 rounded-sm hover:underline"
                >
                  <EnsName name={profile.accountName} className="font-medium text-blue" />
                </Link>
              ) :
              <EnsName name={profile.accountName} address={profile.account} className="font-medium text-ink" />}
          </span>
        }
        aside={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      >
        {locked === null ? null : <p className="text-label-sm text-g-500">{locked}</p>}
      </ProfileHeader>

      {profile.public ?
        (
          <section aria-labelledby="rules" className="grid gap-3">
            <h2 id="rules" className="text-[19px] font-semibold tracking-[-0.025em]">Rules</h2>
            <AgentRules
              can={profile.can}
              never={profile.never}
              verified={profile.specVerified}
              action={profile.specVerified ?
                (
                  // Signed out, the app's frame sends the visitor to sign in or up, then back here to copy.
                  <ButtonLink render={<Link to="/agents/new" search={{ copy: profile.label }} />}>
                    <Icon name="copy" size={16} />Copy this agent
                  </ButtonLink>
                ) :
                undefined}
            />
          </section>
        ) :
        null}

      {profile.erc8004 === null ? null : (
        <Erc8004Card
          listing={{
            agentId: profile.erc8004.agentId,
            active: profile.erc8004.active,
            ensip25: profile.erc8004.ensip25,
            tokenHref: listingTokenUrl(profile.erc8004) ?? undefined,
            fileHref: profile.erc8004.registrationUri ?? undefined
          }}
          reputation={reputationText(profile.reputation)}
        />
      )}

      <section aria-labelledby="checked-on-chain" className="grid gap-3">
        <h2 id="checked-on-chain" className="text-[19px] font-semibold tracking-[-0.025em]">Checked on chain</h2>
        <ChainCheck verdict={profile.check.status} summary={checkSummary(profile.check)} rows={profileRows(profile)}>
          <div className="grid gap-2 rounded-lg px-4 py-3.5 text-label text-g-700 surface-well">
            <b className="font-semibold text-ink">How this is checked</b>
            <ol className="grid list-decimal gap-1.5 pl-5 text-pretty">
              <li>
                Smart Sessions names the agent's session by its config id: keccak256 of the account address and the
                session's permission id.
              </li>
              <li>
                On Base, TradeGuard.configOf(id, SmartSessions, account) must answer the Configuration above.
              </li>
              <li>AgentConfigs.termsOf(Configuration) must answer the Terms above.</li>
            </ol>
            <p className="text-pretty">
              Agents with the same terms are limited the same way. None of this asks you to trust bluechip: anyone can
              read it on Basescan.
            </p>
            <ButtonLink
              variant="ghost"
              size="sm"
              className="justify-self-start"
              render={<Link to="/help/$slug" params={{ slug: "your-name" }} hash={HOW_TO_CHECK} />}
            >
              Check it yourself, step by step
            </ButtonLink>
          </div>
        </ChainCheck>
      </section>
    </ProfileFrame>
  )
}
