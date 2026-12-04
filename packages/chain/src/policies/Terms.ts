/**
 * An agent's terms hash, as `AgentConfigs.termsOf` computes it on chain: the keccak-256 of its packed configuration
 * after its bindings (the version, its key, its lane and the hook, 55 bytes). Two configurations with the same terms
 * limit their agents the same way, so a published spec can be checked against the hash Base answers.
 *
 * @since 0.0.0
 */
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { type Hex, keccak256, slice, zeroHash } from "viem"
import { type Deployment, type SessionContracts, sessionContracts } from "../Deployment.ts"
import { type AgentInit, agentInit, packAgentConfig } from "./AgentConfig.ts"

/**
 * Where an agent's terms start in its packed configuration (`AgentConfig.TERMS`).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const TERMS_OFFSET = 55

/**
 * The terms hash of a configuration.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const termsHashOf = (init: AgentInit): Hex => keccak256(slice(packAgentConfig(init), TERMS_OFFSET))

/**
 * The terms hash `spec` locks on `deployment`, for `contracts` (the deployment's current ones by default): whatever
 * agent it's for, since its key and lane are bindings, not terms.
 *
 * **Example** (The same spec, the same terms)
 *
 * ```ts import.meta.vitest
 * import { deploymentOf } from "@bluechip/chain/ChainDeployment"
 * import { specTerms } from "@bluechip/chain/policies/Terms"
 * import { templateSpec } from "@bluechip/domain/policies/SpecEdits"
 *
 * const base = deploymentOf("base")
 * const spec = templateSpec("stockPicker", "balanced", ["AAPL"])
 * specTerms(base, spec) === specTerms(base, spec) // => true
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const specTerms = (
  deployment: Deployment,
  spec: AgentSpec,
  contracts: SessionContracts = sessionContracts(deployment)
): Hex => termsHashOf(agentInit(deployment, spec, { key: zeroHash, lane: 0 }, contracts))
