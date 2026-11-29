/**
 * Your plan: what it allows, and what you've used of it this period.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import { Authentication } from "../Auth.ts"
import { PlanUsage } from "../plans/Usage.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class PlansApi extends HttpApiGroup.make("plans").add(
  HttpApiEndpoint.get("mine", "/plan", {
    success: PlanUsage
  })
).middleware(Authentication) {}
