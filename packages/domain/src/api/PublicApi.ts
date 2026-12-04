/**
 * What anyone may read without signing in: an account's public profile, an agent's public profile, checked against
 * Base, and a public agent's rules.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { NotFound, Unavailable } from "../Errors.ts"
import { AgentProfile } from "../names/AgentName.ts"
import { RegistrationFile } from "../names/Erc8004.ts"
import { AccountProfile } from "../names/Profile.ts"
import { AgentSpec } from "../policies/AgentSpec.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class PublicApi extends HttpApiGroup.make("public").add(
  HttpApiEndpoint.get("accountProfile", "/public/profiles/:handle", {
    /** The account's handle under bchip.eth: `alice`. */
    params: { handle: Schema.String },
    success: AccountProfile,
    /** `NotFound`: no such name, or its profile isn't public. */
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.get("agentProfile", "/public/agents/:label", {
    /** The agent's label under bchip.eth: `momentum.alice`. */
    params: { label: Schema.String },
    success: AgentProfile,
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.get("agentSpec", "/public/agents/:label/spec", {
    params: { label: Schema.String },
    /** Its rules, only while it's public and they hash to the terms its name holds (and Base, through the profile). */
    success: Schema.Struct({ spec: AgentSpec, template: Schema.NullOr(Schema.String) }),
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.get("erc8004Registration", "/public/erc8004/:seed", {
    /** A listed agent's art seed: its account's address and lane (`0x…-3`). */
    params: { seed: Schema.String },
    /** Its ERC-8004 registration file. */
    success: RegistrationFile,
    error: [NotFound, Unavailable]
  })
) {}
