import type { Agent } from "@bluechip/domain/agents/Agent"
import { NAME_PARENT, NameRefused } from "@bluechip/domain/names/Name"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { PublicAgentRow } from "@bluechip/ui/bluechip/public-agent-row"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { nameDialogAtom } from "../../../../atoms/nameDialog.ts"
import {
  agentNamesAtom,
  agentProfileAtom,
  myNameAtom,
  renameAgentAtom,
  setAgentNameAtom,
  setAgentPublicAtom
} from "../../../../atoms/names.ts"
import { useAgentSeed } from "../../../../hooks/useAgentSeed.ts"
import { accountReactivityKey } from "../../../../lib/api/client.ts"
import { localTimeZone } from "../../../../lib/localTime.ts"
import { refusalText } from "../../../../lib/nameWords.ts"
import { AgentNameDialog, TAKEN } from "../new/review/AgentNameDialog.tsx"
import { Erc8004Section } from "./Erc8004Section.tsx"

/**
 * The agent's name under yours (`momentum.alice.bchip.eth`) with Change, which moves it to another label whenever you
 * like; whether its rules are public (on by default); and the agent directory. Without a name of your own, the way to
 * claim one first; without one of its own, Give it a name. Nothing for a draft or a removed agent, or while names
 * can't be read.
 */
export function AgentNameSection({ agent }: Readonly<{ agent: Agent }>) {
  const mine = useAtomValue(myNameAtom)
  const names = useAtomValue(agentNamesAtom)
  const openName = useAtomSet(nameDialogAtom)
  const setName = useAtomSet(setAgentNameAtom, { mode: "promise" })
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  if (agent.status === "draft" || agent.status === "removed") return null
  if (!AsyncResult.isSuccess(mine) || !AsyncResult.isSuccess(names)) return null

  const name = names.value.names[agent.id]
  const giveName = async () => {
    setSaving(true)
    setFailed(false)
    await setName({ params: { id: agent.id }, payload: { on: true }, reactivityKeys: [accountReactivityKey] })
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }

  return (
    <SettingsSection title="Name and profile" description="Its own name under yours, with a profile anyone can check.">
      {mine.value === null ?
        (
          <SettingsRow title="No name yet" description="Its name goes under yours, so your account needs one first.">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openName(true)}
            >
              Claim your name
            </Button>
          </SettingsRow>
        ) :
        name === undefined ?
        (
          <SettingsRow
            title="No name yet"
            description={failed ? "We couldn't give it one just now. Try again." : "Give it one under yours."}
          >
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              onClick={() => void giveName()}
            >
              Give it a name
            </Button>
          </SettingsRow>
        ) :
        <NameRow agent={agent} name={name} handle={mine.value.handle} names={names.value.names} />}
      {name === undefined ?
        <PublicAgentRow checked={false} unavailable="Give it a name first" /> :
        <PublicRow name={name} agent={agent} />}
    </SettingsSection>
  )
}

/** Its name, and Change: the same field as yours, checked against your other agents' names, with no waiting. */
function NameRow(
  { agent, name, handle, names }: Readonly<{
    agent: Agent
    name: string
    handle: string
    names: Readonly<Record<string, string>>
  }>
) {
  const rename = useAtomSet(renameAgentAtom, { mode: "promise" })
  const { seedOf } = useAgentSeed()
  const [open, setOpen] = useState(false)
  const label = name.slice(0, -(handle.length + NAME_PARENT.length + 2))
  const taken = new Set(
    Object.entries(names).filter(([id]) => id !== agent.id).map(([, other]) =>
      other.slice(0, -(NAME_PARENT.length + 1))
    )
  )

  const save = (next: string) =>
    rename({ params: { id: agent.id }, payload: { label: next }, reactivityKeys: [accountReactivityKey] }).then(
      () => undefined,
      (error: unknown) => {
        throw new Error(
          error instanceof NameRefused ?
            (error.reason === "taken" ? TAKEN : refusalText(error, localTimeZone())) :
            "We couldn't change its name just now. Try again."
        )
      }
    )

  return (
    <>
      <SettingsRow title="Its name" description={<EnsName name={name} className="font-medium text-g-700" />}>
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <Icon name="edit" size={14} />Change
        </Button>
      </SettingsRow>
      <AgentNameDialog
        open={open}
        onOpenChange={setOpen}
        seed={seedOf(agent.id)}
        handle={handle}
        taken={taken}
        initial={label}
        onChoose={save}
      />
    </>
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
