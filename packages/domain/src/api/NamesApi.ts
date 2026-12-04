/**
 * Your name under `bchip.eth`: check a handle, get suggestions, claim, change or release it.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { NotFound, Unavailable } from "../Errors.ts"
import { RequestId } from "../Ids.ts"
import { AccountName, HandleCheck, NameRefused } from "../names/Name.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class NamesApi extends HttpApiGroup.make("names").add(
  HttpApiEndpoint.get("check", "/names/check", {
    query: { handle: Schema.String },
    success: HandleCheck,
    error: Unavailable
  }),
  HttpApiEndpoint.get("suggest", "/names/suggest", {
    success: Schema.Struct({ handles: Schema.Array(Schema.String) }),
    error: Unavailable
  }),
  HttpApiEndpoint.get("mine", "/names/me", {
    /** `null`: no name yet (or none since releasing one). */
    success: Schema.NullOr(AccountName),
    error: Unavailable
  }),
  HttpApiEndpoint.post("claim", "/names/claim", {
    payload: Schema.Struct({ requestId: RequestId, handle: Schema.String }),
    success: AccountName,
    /** `NameRefused`: the handle breaks a rule or is taken, or the name changed too recently to change again. */
    error: [NameRefused, Unavailable]
  }),
  HttpApiEndpoint.post("release", "/names/release", {
    payload: Schema.Struct({ requestId: RequestId }),
    success: Schema.Void,
    /** `NotFound`: there's no name to release. */
    error: [NotFound, Unavailable]
  })
).middleware(Authentication) {}
