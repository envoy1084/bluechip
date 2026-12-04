import type { Agent } from "@bluechip/domain/agents/Agent"
import { avatarSvg, headerSvg } from "@bluechip/domain/art/Art"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentNamesAtom, agentProfileAtom, myNameAtom } from "../../../../../atoms/names.ts"
import { useAgentSeed } from "../../../../../hooks/useAgentSeed.ts"
import { AgentNameSection } from "../AgentNameSection.tsx"

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/**
 * Who the agent is in public: its card as its name and profile show it (its header and butterfly, its name and whose
 * agent it is, linking to your profile when it's public), with its profile's link to copy or open, then its name,
 * public and directory settings. Before its lock it has none of it yet.
 */
export function AgentIdentity({ agent }: Readonly<{ agent: Agent }>) {
  const names = useAtomValue(agentNamesAtom)
  const mine = useAtomValue(myNameAtom)
  const { seedOf } = useAgentSeed()

  if (agent.status === "draft" || agent.status === "removed") {
    return (
      <IllustratedEmpty
        illustration="certificate"
        title={agent.status === "draft" ? "No name until it's locked" : "Removed"}
      >
        {agent.status === "draft" ?
          "Once its rules are locked, it gets its own name under yours, with a public profile anyone can check." :
          "A removed agent's name and profile are taken down."}
      </IllustratedEmpty>
    )
  }

  const name = AsyncResult.isSuccess(names) ? names.value.names[agent.id] : undefined
  const seed = seedOf(agent.id)
  const art = { header: svgUrl(headerSvg(seed)), avatar: svgUrl(avatarSvg(seed)) }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {name === undefined ?
        (
          <ProfileHeader
            {...art}
            title={agent.name}
            subtitle={AsyncResult.isSuccess(mine) && mine.value === null ?
              "No name yet: claim yours, then give it one under it." :
              "No name: turn it on below to give it one under yours."}
          />
        ) :
        <NamedCard name={name} art={art} />}
      <AgentNameSection agent={agent} />
    </div>
  )
}

function NamedCard(
  { name, art }: Readonly<{ name: string; art: { readonly header: string; readonly avatar: string } }>
) {
  const label = name.slice(0, -(NAME_PARENT.length + 1))
  const profile = useAtomValue(agentProfileAtom(label))
  const link = `${location.origin}/agent/${label}`
  const read = AsyncResult.isSuccess(profile) ? profile.value : null

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <ProfileHeader
        header={read?.header ?? art.header}
        avatar={read?.avatar ?? art.avatar}
        title={<EnsName name={name} parentClassName="text-g-400" />}
        subtitle={read === null ?
          undefined :
          (
            <span className="flex max-w-full min-w-0 items-baseline gap-1">
              <span className="shrink-0">An agent of</span>
              {read.accountProfile ?
                (
                  <Link
                    to="/u/$handle"
                    params={{ handle: read.accountName.slice(0, -(NAME_PARENT.length + 1)) }}
                    className="min-w-0 rounded-sm hover:underline"
                  >
                    <EnsName name={read.accountName} className="font-medium text-blue" />
                  </Link>
                ) :
                <EnsName name={read.accountName} className="font-medium text-ink" />}
            </span>
          )}
        aside={
          <span className="flex items-center gap-2">
            <CopyButton text={link} what="the link to its profile" size="md" />
            <ButtonLink size="sm" variant="secondary" render={<Link to="/agent/$label" params={{ label }} />}>
              View profile<Icon name="arrow-up-right" size={14} />
            </ButtonLink>
          </span>
        }
      />
    </div>
  )
}
