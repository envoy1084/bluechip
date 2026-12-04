/**
 * The account's safety: sign-ups and sign-ins, its passkeys (owners), its recovery keys and recoveries, the chats
 * linked to it, and its name under `bchip.eth`.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Platform } from "../channels/Channel.ts"
import { FeedbackKind, FeedbackSource } from "../feedback/Feedback.ts"
import { ChannelLinkId, FeedbackId, PasskeyId, RecoveryKeyId, RecoveryRequestId, SessionId } from "../Ids.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const AccountEvents = {
  AccountCreated: { passkeyId: PasskeyId },
  /** `newDevice` since phase 15: a device the user never signed in on (not the sign-up's first session). */
  SignedIn: { sessionId: SessionId, passkeyId: PasskeyId, newDevice: Schema.optional(Schema.Boolean) },
  SignedOut: { sessionId: SessionId },
  OwnerAdded: { passkeyId: PasskeyId, userOpHash: Schema.String },
  OwnerRemoved: { passkeyId: PasskeyId, userOpHash: Schema.String },
  RecoveryKeyAdded: { recoveryKeyId: RecoveryKeyId, userOpHash: Schema.String },
  RecoveryKeyRemoved: { recoveryKeyId: RecoveryKeyId, userOpHash: Schema.String },
  RecoveryRequested: { recoveryId: RecoveryRequestId, dueAt: Schema.DateTimeUtc },
  RecoveryCancelled: { recoveryId: RecoveryRequestId, via: Schema.String },
  RecoveryCompleted: { recoveryId: RecoveryRequestId, userOpHash: Schema.String },
  ChannelLinked: { linkId: ChannelLinkId, platform: Platform },
  /** `blocked`: bluechip unlinked it because the bot was blocked there. */
  ChannelUnlinked: { linkId: ChannelLinkId, platform: Platform, blocked: Schema.Boolean },
  FeedbackGiven: { feedbackId: FeedbackId, source: FeedbackSource, kind: FeedbackKind },
  /** A name under `bchip.eth` claimed (`alice.bchip.eth`), replaced by another, or released (deleted). */
  NameClaimed: { name: Schema.String },
  NameChanged: { from: Schema.String, to: Schema.String },
  NameReleased: { name: Schema.String },
  /** The account's name set as its primary name on Base, once its operation landed. */
  PrimaryNameSet: { name: Schema.String, userOpHash: Schema.String },
  /** The account's public profile made public, changed (its bio or what it shows) or hidden again. */
  ProfilePublished: { name: Schema.String },
  ProfileUpdated: { name: Schema.String },
  ProfileHidden: { name: Schema.String }
}
