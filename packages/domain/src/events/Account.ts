/**
 * The account's safety: sign-ups and sign-ins, its passkeys (owners), and recoveries.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { PasskeyId, RecoveryRequestId, SessionId } from "../Ids.ts"

/**
 * @stability unstable
 * @category events
 * @since 0.0.0
 */
export const AccountEvents = {
  AccountCreated: { passkeyId: PasskeyId },
  SignedIn: { sessionId: SessionId, passkeyId: PasskeyId },
  SignedOut: { sessionId: SessionId },
  OwnerAdded: { passkeyId: PasskeyId, userOpHash: Schema.String },
  OwnerRemoved: { passkeyId: PasskeyId, userOpHash: Schema.String },
  RecoveryRequested: { recoveryId: RecoveryRequestId, dueAt: Schema.DateTimeUtc },
  RecoveryCancelled: { recoveryId: RecoveryRequestId, via: Schema.String },
  RecoveryCompleted: { recoveryId: RecoveryRequestId, userOpHash: Schema.String }
}
