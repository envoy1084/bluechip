/**
 * Copying a public agent: its spec fitted to what the copier's network offers, with every change said, and what the
 * copy preview shows before the copier locks it.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AgentSpec } from "./AgentSpec.ts"
import { configOf } from "./Policy.ts"
import { type Venue, venues as venuesPolicy } from "./Venues.ts"

/**
 * One change copying made to the original's rules, and why.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class CopyChange extends Schema.Class<CopyChange>("@bluechip/domain/policies/Copy/CopyChange")({
  policy: Schema.String,
  why: Schema.Literals(["venueNotOffered", "newerRulesEngine"])
}) {}

/**
 * A public agent, ready to copy: whose it is, its spec fitted to the copier, whether its published rules were checked
 * against Base, and what copying changed.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class CopyPreview extends Schema.Class<CopyPreview>("@bluechip/domain/policies/Copy/CopyPreview")({
  from: Schema.String,
  accountName: Schema.String,
  agentName: Schema.String,
  template: Schema.NullOr(Schema.String),
  spec: AgentSpec,
  verified: Schema.Boolean,
  changes: Schema.Array(CopyChange)
}) {}

/**
 * The original's spec fitted to the venues the copier's network offers: a venue it doesn't offer is left out (pools
 * stay, as every network offers them), and the copy says so. A newer rules engine than the original's is said too,
 * since the copy locks on the current one.
 *
 * **Example** (0x not offered)
 *
 * ```ts import.meta.vitest
 * import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
 * import { copyFit } from "@bluechip/domain/policies/Copy"
 *
 * const spec = new AgentSpec({ policies: [{ id: "venues", config: { venues: ["pools", "zeroEx"] } }] })
 * copyFit(spec, { offered: ["pools", "kyber"], newerRules: false }).changes.length // => 1
 * ```
 *
 * @stability unstable
 * @category copying
 * @since 0.0.0
 */
export const copyFit = (
  spec: AgentSpec,
  context: { readonly offered: ReadonlyArray<Venue>; readonly newerRules: boolean }
): { readonly spec: AgentSpec; readonly changes: ReadonlyArray<CopyChange> } => {
  const changes: Array<CopyChange> = []
  const venues = configOf(spec.policies, venuesPolicy)
  const kept = venues?.venues.filter((venue) => context.offered.includes(venue)) ?? []
  const fitted = venues === undefined || kept.length === venues.venues.length ?
    spec :
    new AgentSpec({
      policies: spec.policies.map((entry) =>
        entry.id === "venues" ? { id: "venues", config: { venues: kept.length === 0 ? ["pools"] : kept } } : entry
      ) as AgentSpec["policies"]
    })
  if (fitted !== spec) changes.push(new CopyChange({ policy: "venues", why: "venueNotOffered" }))
  if (context.newerRules) changes.push(new CopyChange({ policy: "rulesEngine", why: "newerRulesEngine" }))
  return { spec: fitted, changes }
}
