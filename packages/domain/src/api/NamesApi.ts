/**
 * Your name under `bchip.eth`: check a handle, get suggestions, claim, change or release it.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, NotFound, SignatureRejected, Unavailable } from "../Errors.ts"
import { RequestId, SigningRequestId } from "../Ids.ts"
import { AccountName, HandleCheck, NameRefused, PrimaryNameRequest, PrimaryNameStatus } from "../names/Name.ts"
import { AuthenticationCredential } from "../WebAuthn.ts"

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
  }),
  HttpApiEndpoint.get("primary", "/names/primary", {
    success: Schema.Struct({ status: PrimaryNameStatus })
  }),
  HttpApiEndpoint.post("preparePrimary", "/names/primary", {
    payload: Schema.Struct({ requestId: RequestId }),
    success: PrimaryNameRequest,
    /** `NotFound`: no name to show. `Forbidden`: not offered on this network. */
    error: [NotFound, Forbidden, Conflict, Unavailable]
  }),
  HttpApiEndpoint.post("confirmPrimary", "/names/primary/:id/confirm", {
    params: { id: SigningRequestId },
    payload: Schema.Struct({ credential: AuthenticationCredential }),
    success: Schema.Void,
    error: [NotFound, SignatureRejected, Unavailable]
  })
).middleware(Authentication) {}
