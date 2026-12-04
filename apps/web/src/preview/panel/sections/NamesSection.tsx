// The panel's Names tab: your name under bchip.eth and whether Base shows it, each agent's name in any state its
// pages show, the names sending resolves, and a link to every screen names appear on.
import { NAME_PARENT, type PrimaryNameStatus } from "@bluechip/domain/names/Name"
import { useState } from "react"
import {
  type AgentNameState,
  agentNameStateOf,
  canChangeName,
  type NameKind,
  nameKindOf,
  type ProfileState,
  profileStateOf,
  setAgentNameState,
  setMyName,
  setNameChangeable,
  setPrimary,
  setProfileState
} from "../actions/names.ts"
import { Group, Pick, Row, Segmented, usePreview } from "../controls.tsx"

const PRIMARY_OPTIONS: ReadonlyArray<{ readonly value: PrimaryNameStatus; readonly label: string }> = [
  { value: "shown", label: "Shown" },
  { value: "notShown", label: "Not shown" },
  { value: "notOffered", label: "Not offered" },
  { value: "unknown", label: "Couldn't read" }
]

const PROFILE_OPTIONS: ReadonlyArray<{ readonly value: ProfileState; readonly label: string }> = [
  { value: "off", label: "Off" },
  { value: "public", label: "Public, nothing added" },
  { value: "bio", label: "Public, with a bio" },
  { value: "holdings", label: "Public, showing what it holds" },
  { value: "full", label: "Public, bio and holdings" }
]

const AGENT_NAME_OPTIONS: ReadonlyArray<{ readonly value: AgentNameState; readonly label: string }> = [
  { value: "public", label: "Named, public" },
  { value: "listed", label: "Named, public, listed on ERC-8004" },
  { value: "private", label: "Named, private" },
  { value: "mismatch", label: "Named, records don't match Base" },
  { value: "off", label: "No name (turned off)" }
]

// Names to type where money is sent, and what each shows.
const SENDING: ReadonlyArray<{ readonly name: string; readonly what: string }> = [
  { name: "alex", what: "someone's bluechip name" },
  { name: "nick.eth", what: "an ENS name with an address for every network" },
  { name: "oldwallet.eth", what: "only an Ethereum address, so it asks you to acknowledge" },
  { name: "averyveryverylongname.eth", what: "a long name, shortened" },
  { name: "nobody", what: "a name with no address" }
]

function PageLink({ href, children }: Readonly<{ href: string; children: string }>) {
  return (
    <a href={href} className="text-[12.5px] font-medium text-blue underline-offset-2 hover:underline">
      {children}
    </a>
  )
}

export function NamesSection() {
  const store = usePreview()
  const { world } = store
  const names = world.names
  const agents = world.agents.agents.filter((agent) => agent.status !== "draft" && agent.status !== "removed")
  const [picked, setPicked] = useState<string>("")
  const agent = agents.find((each) => each.id === picked) ?? agents[0]
  const label = agent === undefined ? undefined : names.agentLabels.get(agent.id)
  const publicLabel = [...names.agentLabels].find(([id, each]) => !names.private.has(id) && !names.mismatched.has(each))
    ?.[1]

  return (
    <>
      <Group title="Your name" hint={names.mine === null ? "No name: Home offers one." : names.mine.name}>
        <Row label="Name">
          <Segmented<NameKind>
            value={nameKindOf(world)}
            options={[
              { value: "none", label: "None" },
              { value: "short", label: "Short" },
              { value: "long", label: "63 characters" }
            ]}
            onChange={(kind) => store.act(setMyName(kind))}
          />
        </Row>
        {names.mine === null ? null : (
          <Row label="Changing it">
            <Segmented<"now" | "later">
              value={canChangeName(world) ? "now" : "later"}
              options={[{ value: "now", label: "Can change now" }, { value: "later", label: "Changed 12 days ago" }]}
              onChange={(when) => store.act(setNameChangeable(when === "now"))}
            />
          </Row>
        )}
        {names.mine === null ? null : (
          <Row label="Public profile">
            <Pick
              label="Public profile"
              value={profileStateOf(world)}
              options={PROFILE_OPTIONS}
              onChange={(state) => store.act(setProfileState(state))}
            />
          </Row>
        )}
        <Row label="On Base (the account shows as the name)">
          <Pick
            label="On Base"
            value={names.primary}
            options={PRIMARY_OPTIONS}
            onChange={(status) => store.act(setPrimary(status))}
          />
        </Row>
      </Group>

      <Group
        title="Agent names"
        hint={names.mine === null ?
          "Agents are named under your name: give the account one first." :
          agent === undefined ?
          "No locked agents: add one on the Agents tab." :
          label === undefined ?
          "No name." :
          `${label}.${NAME_PARENT}`}
      >
        {agent === undefined || names.mine === null ? null : (
          <>
            <Pick
              label="Agent"
              value={agent.id}
              options={agents.map((each) => ({ value: each.id, label: each.name }))}
              onChange={setPicked}
            />
            <Row label="Its name">
              <Pick
                label="Its name"
                value={agentNameStateOf(world, agent.id)}
                options={AGENT_NAME_OPTIONS}
                onChange={(state) => store.act(setAgentNameState(agent.id, state))}
              />
            </Row>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <PageLink href={`/agents/${agent.id}/identity`}>Its identity tab</PageLink>
              {label === undefined ? null : <PageLink href={`/agent/${label}`}>Its public profile</PageLink>}
            </div>
          </>
        )}
      </Group>

      <Group title="Sending to a name" hint="Type these in Withdraw, or ask the assistant to send to one.">
        <ul className="grid gap-1 text-[12.5px] text-g-700">
          {SENDING.map((each) => (
            <li key={each.name}>
              <span className="font-mono text-ink">{each.name}</span>: {each.what}
            </li>
          ))}
        </ul>
      </Group>

      <Group title="Screens with names">
        <div className="grid gap-1">
          <PageLink href="/welcome/name">Sign-up: choose a name</PageLink>
          <PageLink href="/home">Home: claim your name card (with no name)</PageLink>
          <PageLink href="/settings">Settings: Your name (the person icon beside the QR code)</PageLink>
          {names.mine === null ?
            null :
            <PageLink href={`/u/${names.mine.handle}`}>Your public profile (turn it on above)</PageLink>}
          <PageLink href="/agents/new">New agent: its name and listing on ERC-8004 at review</PageLink>
          {publicLabel === undefined ? null : (
            <>
              <PageLink href={`/agent/${publicLabel}`}>A public agent's profile</PageLink>
              <PageLink href={`/agents/new?copy=${publicLabel}`}>Copy an agent by name</PageLink>
            </>
          )}
          <PageLink href="/portfolio?withdrawTo=nick.eth&withdrawAmount=25000000">Withdraw $25 to nick.eth</PageLink>
          <PageLink href="/portfolio?withdrawTo=oldwallet.eth&withdrawAmount=25000000">
            Withdraw to a name with only an Ethereum address
          </PageLink>
          <PageLink href="/activity">Activity: who sent and received, by name</PageLink>
        </div>
      </Group>
    </>
  )
}
