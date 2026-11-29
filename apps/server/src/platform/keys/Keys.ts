// The one port every private key goes through: agents' session keys and the guard key, sealed in Postgres under the
// key-encryption key from the deployment's secrets (`AGENT_KEY_ENCRYPTION_KEY`, only in the roles that sign). A KMS
// later replaces this adapter, not its callers.
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import type { Address, Hex } from "viem"
import { type LocalAccount, privateKeyToAccount } from "viem/accounts"
import { decryptKey, encryptKey, newAgentKey } from "./Sealing.ts"

/** A sealed key didn't open: sealed for another owner, changed, or under another key-encryption key. */
export class KeyError extends Schema.TaggedError<KeyError>("@bluechip/server/Keys/KeyError")("KeyError", {
  owner: Schema.String,
  cause: Schema.Defect()
}) {}

/** Private keys, sealed for their owner (an agent's id, or `guard`). */
export class Keys extends Context.Service<Keys, {
  /** A new key for `owner`: its address and its sealed private key, to store. */
  readonly generate: (owner: string) => Effect.Effect<{ readonly address: Address; readonly sealed: string }>
  readonly seal: (owner: string, privateKey: Hex) => Effect.Effect<string>
  /** The account `sealed` holds, for signing. */
  readonly unseal: (owner: string, sealed: string) => Effect.Effect<LocalAccount, KeyError>
}>()("@bluechip/server/Keys") {
  static readonly layer = Layer.effect(
    Keys,
    Effect.gen(function*() {
      const secret = yield* Config.Redacted("AGENT_KEY_ENCRYPTION_KEY")
      // A key-encryption key of the wrong size is a misconfigured deployment: refuse to start (a defect).
      yield* Effect.sync(() => encryptKey(secret, "check", `0x${"00".repeat(32)}`))

      return Keys.of({
        generate: (owner) =>
          Effect.sync(() => {
            const key = newAgentKey(secret, owner)
            return { address: key.address, sealed: key.ciphertext }
          }),
        seal: (owner, privateKey) => Effect.sync(() => encryptKey(secret, owner, privateKey)),
        unseal: (owner, sealed) =>
          Effect.try({
            try: () => privateKeyToAccount(decryptKey(secret, owner, sealed)),
            catch: (cause) => new KeyError({ owner, cause })
          })
      })
    })
  )
}
