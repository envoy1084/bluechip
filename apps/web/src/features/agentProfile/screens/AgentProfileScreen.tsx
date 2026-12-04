import { NotFound } from "@bluechip/domain/Errors"
import { anchorOf } from "@bluechip/domain/knowledge/Knowledge"
import type { AgentProfile } from "@bluechip/domain/names/AgentName"
import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { AgentRules } from "@bluechip/ui/bluechip/agent-rules"
import { ChainCheck } from "@bluechip/ui/bluechip/chain-check"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { Erc8004Card } from "@bluechip/ui/bluechip/erc8004"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { ButtonLink } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentProfileAtom, publicAgentSpecAtom } from "../../../atoms/names.ts"
import { ProfileFrame } from "../../../components/layout/ProfileFrame.tsx"
import { useStockLookup } from "../../../hooks/useStockLookup.ts"
import { listingTokenUrl, reputationText } from "../../../lib/erc8004.ts"
import { specGlance } from "../../../lib/specGlance.ts"
import { checkSummary, PROFILE_STATUS, profileRows } from "../model/profile.ts"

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
      />

      {profile.public ?
        (
          <section aria-labelledby="rules" className="grid gap-3">
            <h2 id="rules" className="text-[19px] font-semibold tracking-[-0.025em]">Rules</h2>
            {profile.specVerified ?
              <PublicRules label={profile.label} /> :
              <AgentRules can={profile.can} never={profile.never} verified={false} />}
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
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="checked-on-chain" className="text-[19px] font-semibold tracking-[-0.025em]">Checked on chain</h2>
          <Link
            to="/help/$slug"
            params={{ slug: "your-name" }}
            hash={HOW_TO_CHECK}
            className="text-label font-medium text-blue hover:underline"
          >
            Check it yourself
          </Link>
        </div>
        <p className="-mt-1.5 text-label text-g-500">
          Base enforces these limits. Anyone can read them on Basescan.
        </p>
        <ChainCheck verdict={profile.check.status} summary={checkSummary(profile.check)} rows={profileRows(profile)} />
      </section>
    </ProfileFrame>
  )
}

/** Its rules as the new agent's review shows them, read from the spec its name links to, with Copy this agent. */
function PublicRules({ label }: Readonly<{ label: string }>) {
  const spec = useAtomValue(publicAgentSpecAtom(label))
  const { nameOf } = useStockLookup()

  if (!AsyncResult.isSuccess(spec)) return <SkeletonBlock aria-busy className="h-[320px] w-full rounded-lg" />
  return (
    <AgentGlance
      {...specGlance(spec.value.spec, nameOf)}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-label-sm text-gain">
            <Icon name="check-circle" size={13} />Checked on chain, so a copy gets the same limits
          </span>
          {/* Signed out, the app's frame sends the visitor to sign in or up, then back here to copy. */}
          <ButtonLink size="sm" render={<Link to="/agents/new" search={{ copy: label }} />}>
            <Icon name="copy" size={14} />Copy this agent
          </ButtonLink>
        </div>
      }
    />
  )
}
