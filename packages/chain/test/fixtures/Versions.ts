// Base's deployment after a release of new contracts: `v1` as Base runs it today, and a `v2` made current, whose guard
// and rule set are at other addresses (as a new, immutable version's would be).
import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { currentContracts, type Deployment, sessionContracts } from "@bluechip/chain/Deployment"

const base = deploymentOf("base")

export const v1 = sessionContracts(base)

export const V2_GUARD = "0x00000000000000000000000000000000000000a2"
export const V2_RULES = "0x00000000000000000000000000000000000000b2"

export const baseOnV2: Deployment = {
  ...base,
  contracts: {
    current: "v2",
    versions: {
      ...base.contracts.versions,
      v2: { ...currentContracts(base), tradeGuard: V2_GUARD, standardRules: V2_RULES }
    }
  }
}

// The guard's address in each of a session's slots (Smart Sessions' validation, then `SessionHook`'s execution).
export const guardsOf = (policies: ReadonlyArray<{ readonly type: string; readonly address?: string }>) =>
  policies.flatMap((policy) => policy.type === "custom" || policy.type === "execution" ? [policy.address] : [])
