import type { Agent } from "@bluechip/domain/agents/Agent"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { PublicAgentRow } from "@bluechip/ui/bluechip/public-agent-row"
import { Switch } from "@bluechip/ui/components/switch"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import {
  agentNamesAtom,
  agentProfileAtom,
  myNameAtom,
  setAgentNameAtom,
  setAgentPublicAtom
} from "../../../../atoms/names.ts"
import { accountReactivityKey } from "../../../../lib/api/client.ts"
import { Erc8004Section } from "./Erc8004Section.tsx"

/**
 * Whether the agent has a name under yours (`momentum.alice.bchip.eth`), with a switch to turn it off or on, and
 * whether its rules are public (on by default for a named agent). Without a name of your own, the way to claim one
 * first. Nothing for a draft or a removed agent, or while names can't be read.
 */
export function AgentNameSection({ agent }: Readonly<{ agent: Agent }>) {
  const mine = useAtomValue(myNameAtom)
  const names = useAtomValue(agentNamesAtom)
  const setName = useAtomSet(setAgentNameAtom, { mode: "promise" })
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  if (agent.status === "draft" || agent.status === "removed") return null
  if (!AsyncResult.isSuccess(mine) || !AsyncResult.isSuccess(names)) return null

  const named = names.value.names[agent.id] !== undefined
  const toggle = async (on: boolean) => {
    setSaving(true)
    setFailed(false)
    await setName({ params: { id: agent.id }, payload: { on }, reactivityKeys: [accountReactivityKey] })
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }

  return (
    <SettingsSection title="Name" description="Its own name under yours, with a public profile anyone can check.">
      {mine.value === null ?
        (
          <SettingsRow title="No name yet" description="Its name goes under yours, so your account needs one first.">
            <Link to="/settings" hash="your-name" className="text-label font-medium text-blue hover:underline">
              Claim your name first
            </Link>
          </SettingsRow>
        ) :
        (
          <SettingsRow
            title={<label htmlFor={`agent-name-${agent.id}`}>Give it a name</label>}
            description={failed ?
              "We couldn't change that just now. Try again." :
              named ?
              "Its name and profile are public. Turning it off takes them down, and makes it private." :
              "It has no name. Turn it on to give it one under yours."}
          >
            <Switch
              id={`agent-name-${agent.id}`}
              checked={named}
              disabled={saving}
              onCheckedChange={(on) => void toggle(on)}
            />
          </SettingsRow>
        )}
      {named ?
        <PublicRow name={names.value.names[agent.id]!} agent={agent} /> :
        <PublicAgentRow checked={false} unavailable="Give it a name first" />}
    </SettingsSection>
  )
}

/** Whether a named agent's rules are public on its profile (they are, until its owner turns it off). */
function PublicRow({ name, agent }: Readonly<{ name: string; agent: Agent }>) {
  const label = name.slice(0, -(NAME_PARENT.length + 1))
  const profile = useAtomValue(agentProfileAtom(label))
  const setPublic = useAtomSet(setAgentPublicAtom, { mode: "promise" })
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const toggle = async (on: boolean) => {
    setSaving(true)
    setFailed(false)
    await setPublic({ params: { id: agent.id }, payload: { on }, reactivityKeys: [accountReactivityKey] })
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }

  return (
    <>
      <PublicAgentRow
        checked={AsyncResult.isSuccess(profile) && profile.value.public}
        busy={saving || !AsyncResult.isSuccess(profile)}
        {...(failed ? { problem: "We couldn't change that just now. Try again." } : {})}
        onCheckedChange={(on) => void toggle(on)}
      />
      {AsyncResult.isSuccess(profile) ? <Erc8004Section agent={agent} label={label} profile={profile.value} /> : null}
    </>
  )
}
