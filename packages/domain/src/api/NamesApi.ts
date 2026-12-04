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
import { Address, AgentId, RequestId, SigningRequestId } from "../Ids.ts"
import { AgentNameInfo } from "../names/AgentName.ts"
import { ListingRequest } from "../names/Erc8004.ts"
import { AccountName, HandleCheck, NameRefused, PrimaryNameRequest, PrimaryNameStatus } from "../names/Name.ts"
import { ProfileRefused, ProfileSettings } from "../names/Profile.ts"
import { Recipient } from "../names/Recipient.ts"
import { CopyPreview } from "../policies/Copy.ts"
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
  HttpApiEndpoint.get("resolve", "/names/resolve", {
    query: { name: Schema.String },
    success: Recipient,
    /** `NotFound`: not a valid name, or it lists no address bluechip can send to. */
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.post("lookup", "/names/lookup", {
    /** Up to 50 addresses; more are left out. */
    payload: Schema.Struct({ addresses: Schema.Array(Address) }),
    /** Each address's primary name on Base, `null` without one (or when ENS couldn't answer). */
    success: Schema.Struct({ names: Schema.Record(Schema.String, Schema.NullOr(Schema.String)) })
  }),
  HttpApiEndpoint.get("agentNames", "/names/agents", {
    /** Your agents' names, by agent id; an agent without one is left out. */
    success: Schema.Struct({ names: Schema.Record(Schema.String, Schema.String) }),
    error: Unavailable
  }),
  HttpApiEndpoint.post("setAgentName", "/names/agents/:id", {
    params: { id: AgentId },
    payload: Schema.Struct({ on: Schema.Boolean }),
    success: AgentNameInfo,
    /** `NotFound`: not your agent, or (turning it on) your account has no name. */
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.post("renameAgent", "/names/agents/:id/rename", {
    params: { id: AgentId },
    /** The label before your name: `fast-mover` for `fast-mover.alice.bchip.eth`. It can change any time. */
    payload: Schema.Struct({ label: Schema.String }),
    success: AgentNameInfo,
    /** `NameRefused`: the label breaks a rule, or another of your agents has it. `NotFound`: not yours, or unnamed. */
    error: [NameRefused, NotFound, Unavailable]
  }),
  HttpApiEndpoint.post("setAgentPublic", "/names/agents/:id/public", {
    params: { id: AgentId },
    payload: Schema.Struct({ on: Schema.Boolean }),
    success: Schema.Void,
    /** `NotFound`: not your agent, or it has no name. */
    error: [NotFound, Unavailable]
  }),
  HttpApiEndpoint.post("prepareListing", "/names/agents/:id/erc8004", {
    params: { id: AgentId },
    payload: Schema.Struct({ requestId: RequestId }),
    success: ListingRequest,
    /** `NotFound`: not your agent, or unnamed. `Forbidden`: not offered here, not public, or already listed. */
    error: [NotFound, Forbidden, Conflict, Unavailable]
  }),
  HttpApiEndpoint.post("confirmListing", "/names/erc8004/:id/confirm", {
    params: { id: SigningRequestId },
    payload: Schema.Struct({ credential: AuthenticationCredential }),
    success: Schema.Void,
    error: [NotFound, SignatureRejected, Unavailable]
  }),
  HttpApiEndpoint.post("copyPreview", "/names/agents/copy", {
    /** A public bluechip agent's name: `momentum.alice.bchip.eth` or `momentum.alice`. */
    payload: Schema.Struct({ name: Schema.String }),
    success: CopyPreview,
    /** `NotFound`: no such agent, not public, or its rules don't check out against Base. */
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
  }),
  HttpApiEndpoint.get("profile", "/names/profile", {
    /** Your public profile's settings (off, with no bio, without a name). */
    success: ProfileSettings,
    error: Unavailable
  }),
  HttpApiEndpoint.post("setProfile", "/names/profile", {
    payload: Schema.Struct({
      requestId: RequestId,
      public: Schema.Boolean,
      bio: Schema.NullOr(Schema.String),
      allocation: Schema.Boolean
    }),
    success: ProfileSettings,
    /** `ProfileRefused`: the bio breaks a rule, or there's no name to carry the profile. */
    error: [ProfileRefused, Unavailable]
  })
).middleware(Authentication) {}
