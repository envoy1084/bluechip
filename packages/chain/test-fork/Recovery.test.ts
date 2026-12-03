// Recovery on a fork of Base: a recovery passkey's and the guard's sessions locked through Namera's Smart Sessions,
// the recovery passkey asking for an owner change through RecoveryDelayPolicy, the guard's key cancelling one, and one
// made once 48 hours have passed. The fork's clock moves ahead last, for the file's own fork only.
import { credentialIdOf, ownersOf } from "@bluechip/chain/account/Owners"
import {
  cancelCall,
  guardSession,
  RECOVERY_DELAY_SECONDS,
  recoveryCalls,
  recoverySession,
  requestCall,
  requestedAt,
  setupCalls
} from "@bluechip/chain/account/Recovery"
import { ChainClient } from "@bluechip/chain/ChainClient"
import { baseDeployment } from "@bluechip/chain/deployments/Base"
import { lockedGrant } from "@bluechip/chain/policies/Session"
import { DevnetClock } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { softwarePasskey } from "@bluechip/devnet/Passkeys"
import { TestAccounts } from "@bluechip/devnet/TestAccounts"
import { assert, layer } from "@effect/vitest"
import * as Grant from "@namera-ai/sdk/Grant"
import * as Effect from "effect/Effect"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"

layer(DevnetTest.layerFork, { timeout: "180 seconds" })("recovery on Base", (it) => {
  it.effect("asked for by the recovery passkey, then cancelled by the guard's key", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const accounts = yield* TestAccounts
      const account = yield* accounts.make()
      const recoveryKey = softwarePasskey()
      const guardKey = privateKeyToAccount(generatePrivateKey())
      const recovery = recoverySession({
        deployment: baseDeployment,
        publicKey: recoveryKey.publicKey,
        id: "cancelled"
      })
      const guard = guardSession({ deployment: baseDeployment, signer: guardKey.address, id: "cancelled" })
      yield* account.send(setupCalls(recovery, guard))
      const calls = recoveryCalls({ newOwner: softwarePasskey().publicKey, oldOwners: [account.owner.publicKey] })

      const asRecovery = yield* lockedGrant(account.smartAccount, recovery).pipe(
        Effect.flatMap((grant) =>
          Effect.promise(() => Grant.toAccount(chain.client, { grant, signer: recoveryKey, check: false }))
        )
      )
      const asGuard = yield* lockedGrant(account.smartAccount, guard).pipe(
        Effect.flatMap((grant) =>
          Effect.promise(() => Grant.toAccount(chain.client, { grant, signer: guardKey, check: false }))
        )
      )

      yield* accounts.sendAs(asRecovery, [requestCall(baseDeployment, calls)])
      const requested = yield* requestedAt(account.account, calls[0]!)
      yield* accounts.sendAs(asGuard, [cancelCall(baseDeployment, calls)])

      assert.deepStrictEqual(
        { requested: requested !== undefined, after: yield* requestedAt(account.account, calls[0]!) },
        { requested: true, after: undefined }
      )
    }))

  it.effect("made 48 hours after it was asked for: the new passkey owns the account alone", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const accounts = yield* TestAccounts
      const account = yield* accounts.make()
      const recoveryKey = softwarePasskey()
      const newOwner = softwarePasskey()
      const recovery = recoverySession({ deployment: baseDeployment, publicKey: recoveryKey.publicKey, id: "made" })
      const guard = guardSession({
        deployment: baseDeployment,
        signer: privateKeyToAccount(generatePrivateKey()).address,
        id: "made"
      })
      yield* account.send(setupCalls(recovery, guard))
      const calls = recoveryCalls({ newOwner: newOwner.publicKey, oldOwners: [account.owner.publicKey] })
      const asRecovery = yield* lockedGrant(account.smartAccount, recovery).pipe(
        Effect.flatMap((grant) =>
          Effect.promise(() => Grant.toAccount(chain.client, { grant, signer: recoveryKey, check: false }))
        )
      )
      yield* accounts.sendAs(asRecovery, [requestCall(baseDeployment, calls)])
      const early = yield* accounts.sendAs(asRecovery, calls).pipe(Effect.result)

      yield* (yield* DevnetClock).moveAhead(RECOVERY_DELAY_SECONDS + 60)
      yield* accounts.sendAs(asRecovery, calls)

      assert.deepStrictEqual(
        { early: early._tag, owners: yield* ownersOf(account.account) },
        { early: "Failure", owners: { threshold: 1, credentialIds: [credentialIdOf(newOwner.publicKey)] } }
      )
    }))
})
