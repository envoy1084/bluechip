import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { privateKeyToAccount } from "viem/accounts"
import { Keys } from "../../../../src/platform/keys/Keys.ts"

const KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
// Fresh: a layer built inside a test is memoized with the file's, which would hand back the first key-encryption key.
const config = (secret: string) =>
  Layer.fresh(Keys.layer).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ AGENT_KEY_ENCRYPTION_KEY: secret })))
  )
const SECRET = Buffer.alloc(32, 7).toString("base64")
const OTHER_SECRET = Buffer.alloc(32, 9).toString("base64")

layer(config(SECRET))("Keys", (it) => {
  describe("unseal", () => {
    it.effect("opens what was sealed for the same owner", () =>
      Effect.gen(function*() {
        const keys = yield* Keys
        const sealed = yield* keys.seal("agent_01", KEY)

        const account = yield* keys.unseal("agent_01", sealed)

        assert.strictEqual(account.address, privateKeyToAccount(KEY).address)
      }))

    it.effect("refuses a key sealed for another owner", () =>
      Effect.gen(function*() {
        const keys = yield* Keys
        const sealed = yield* keys.seal("agent_01", KEY)

        const error = yield* Effect.flip(keys.unseal("agent_02", sealed))

        assert.deepStrictEqual([error._tag, error.owner], ["KeyError", "agent_02"])
      }))

    it.effect("refuses a key sealed under another key-encryption key", () =>
      Effect.gen(function*() {
        const sealed = yield* Effect.flatMap(Keys, (keys) => keys.seal("agent_01", KEY)).pipe(
          Effect.provide(config(OTHER_SECRET))
        )

        const error = yield* Effect.flip(Effect.flatMap(Keys, (keys) => keys.unseal("agent_01", sealed)))

        assert.strictEqual(error._tag, "KeyError")
      }))
  })

  describe("generate", () => {
    it.effect("a new key, its address the one its sealed key opens to", () =>
      Effect.gen(function*() {
        const keys = yield* Keys

        const generated = yield* keys.generate("guard")

        assert.strictEqual((yield* keys.unseal("guard", generated.sealed)).address, generated.address)
      }))
  })
})

describe("Keys.layer", () => {
  layer(Layer.empty)((it) => {
    it.effect("refuses to start with a key-encryption key that isn't 32 bytes", () =>
      Effect.gen(function*() {
        const exit = yield* Effect.exit(Layer.build(config(Buffer.alloc(16).toString("base64"))).pipe(Effect.scoped))

        assert.isTrue(exit._tag === "Failure")
      }))
  })
})
