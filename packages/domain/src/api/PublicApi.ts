/**
 * What anyone may read without signing in: an agent's public profile, checked against Base.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { NotFound, Unavailable } from "../Errors.ts"
import { AgentProfile } from "../names/AgentName.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class PublicApi extends HttpApiGroup.make("public").add(
  HttpApiEndpoint.get("agentProfile", "/public/agents/:label", {
    /** The agent's label under bchip.eth: `momentum.alice`. */
    params: { label: Schema.String },
    success: AgentProfile,
    error: [NotFound, Unavailable]
  })
) {}
