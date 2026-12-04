// The panel's names actions: your name under bchip.eth (none, short or as long as a label goes, and whether it can
// change yet), whether Base shows it, your public profile, and each agent's name: on or off, public or private, listed on ERC-8004, and
// whether its records match the chain.
import { agentLabel } from "@bluechip/domain/names/AgentName"
import { HANDLE_MAX } from "@bluechip/domain/names/Handle"
import { PrimaryNameStatus } from "@bluechip/domain/names/Name"
import * as DateTime from "effect/DateTime"
import { type ActionDef, defineAction } from "../../store.ts"
import { accountChanged } from "../../world/account/changes.ts"
import { accountNameOf } from "../../world/names.ts"
import type { World } from "../../world/World.ts"

const NAME_KINDS = ["none", "short", "long"] as const
export type NameKind = typeof NAME_KINDS[number]

const SHORT_HANDLE = "bluefin"
const LONG_HANDLE = "thelongestnameabluechipaccountcanhaveunderbchipethsixtythreechar".slice(0, HANDLE_MAX)

/** Which of the panel's names the account has. */
export const nameKindOf = (world: World): NameKind =>
  world.names.mine === null ? "none" : world.names.mine.handle.length > 30 ? "long" : "short"

/** Whether your name can change now, or was changed too recently. */
export const canChangeName = (world: World): boolean =>
  world.names.mine !== null && world.names.mine.nextChangeAt === null

const oneOf = <A extends string>(value: unknown, options: ReadonlyArray<A>, fallback: A): A =>
  options.find((option) => option === value) ?? fallback

// Your name, claimed two months ago (it can change) or 12 days ago (it can't for 18 more).
const claim = (world: World, handle: string, changeable: boolean) => {
  const names = world.names
  const now = DateTime.nowUnsafe()
  if (names.mine !== null) names.taken.delete(names.mine.handle)
  names.taken.add(handle)
  names.mine = accountNameOf(handle, DateTime.subtract(now, { days: changeable ? 61 : 12 }), now)
}

export const setMyName = defineAction("names.mine", (world, value) => {
  const names = world.names
  const kind = oneOf(value, NAME_KINDS, "short")

  if (kind === "none") {
    if (names.mine !== null) names.taken.delete(names.mine.handle)
    names.mine = null
    names.agentLabels.clear()
    if (names.primary === "shown") names.primary = "notShown"
    names.profile = { public: false, bio: null, allocation: false }
    return [accountChanged()]
  }

  claim(world, kind === "long" ? LONG_HANDLE : SHORT_HANDLE, canChangeName(world) || names.mine === null)
  const handle = names.mine!.handle
  const named = [...names.agentLabels.keys()]
  names.agentLabels.clear()
  for (const record of world.agents.agents) {
    if (!named.includes(record.id) && named.length > 0) continue
    if (record.status === "draft" || record.status === "removed") continue
    names.agentLabels.set(record.id, agentLabel(record.name, handle, new Set(names.agentLabels.values())))
  }
  return [accountChanged()]
})

export const setNameChangeable = defineAction("names.changeable", (world, value) => {
  if (world.names.mine === null) return
  claim(world, world.names.mine.handle, value === true)
  return [accountChanged()]
})

export const setPrimary = defineAction("names.primary", (world, value) => {
  world.names.primary = oneOf(value, PrimaryNameStatus.literals, "notShown")
  return [accountChanged()]
})

const AGENT_NAME_STATES = ["off", "public", "private", "listed", "mismatch"] as const
export type AgentNameState = typeof AGENT_NAME_STATES[number]

/** Where an agent's name stands, as the panel offers it. */
export const agentNameStateOf = (world: World, agentId: string): AgentNameState => {
  const names = world.names
  const label = names.agentLabels.get(agentId)
  if (label === undefined) return "off"
  if (names.mismatched.has(label)) return "mismatch"
  if (names.private.has(agentId)) return "private"
  return names.listed.has(agentId) ? "listed" : "public"
}

export const setAgentNameState = defineAction("names.agent", (world, id, value) => {
  const names = world.names
  const agentId = String(id)
  const record = world.agents.agents.find((agent) => agent.id === agentId)
  const state = oneOf(value, AGENT_NAME_STATES, "public")
  if (record === undefined || names.mine === null) return

  const before = names.agentLabels.get(agentId)
  if (before !== undefined) names.mismatched.delete(before)
  names.private.delete(agentId)
  if (state === "off") {
    names.agentLabels.delete(agentId)
    return [accountChanged()]
  }

  const others = new Set([...names.agentLabels].filter(([each]) => each !== agentId).map(([, label]) => label))
  const label = before ?? agentLabel(record.name, names.mine.handle, others)
  names.agentLabels.set(agentId, label)
  if (state === "private") names.private.add(agentId)
  if (state === "mismatch") names.mismatched.add(label)
  if (state === "listed" && !names.listed.has(agentId)) names.listed.set(agentId, String(2_000 + names.listed.size))
  if (state === "public") names.listed.delete(agentId)
  return [accountChanged()]
})

const PROFILE_STATES = ["off", "public", "bio", "holdings", "full"] as const
export type ProfileState = typeof PROFILE_STATES[number]

const SAMPLE_BIO = "Long-term, mostly chips. Agents do the rebalancing."

/** Your public profile as the panel offers it: off, public bare, with a bio, showing what it holds, or both. */
export const profileStateOf = (world: World): ProfileState => {
  const { allocation, bio } = world.names.profile
  if (!world.names.profile.public) return "off"
  return bio !== null && allocation ? "full" : bio !== null ? "bio" : allocation ? "holdings" : "public"
}

export const setProfileState = defineAction("names.profile", (world, value) => {
  const state = oneOf(value, PROFILE_STATES, "full")
  world.names.profile = {
    public: state !== "off",
    bio: state === "bio" || state === "full" ? SAMPLE_BIO : null,
    allocation: state === "holdings" || state === "full"
  }
  return [accountChanged()]
})

export const NAMES_ACTIONS: ReadonlyArray<ActionDef> = [
  setProfileState,
  setMyName,
  setNameChangeable,
  setPrimary,
  setAgentNameState
].map((action) => action.def)
