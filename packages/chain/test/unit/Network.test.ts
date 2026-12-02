import { NetworkConfig } from "@bluechip/chain/Network"
import { assert, describe, it } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

describe("NetworkConfig", () => {
  it.effect.each(
    [
      { name: "unset in development: local", env: {}, expected: "local" },
      { name: "set in test", env: { NODE_ENV: "test", NETWORK: "sepolia" }, expected: "sepolia" },
      { name: "set in production", env: { NODE_ENV: "production", NETWORK: "base" }, expected: "base" },
      { name: "unset in production: refused", env: { NODE_ENV: "production" }, expected: "refused" },
      { name: "not a network: refused", env: { NETWORK: "mainnet" }, expected: "refused" }
    ] as const
  )("$name", ({ env, expected }) =>
    Effect.gen(function*() {
      const parsed = yield* Effect.result(NetworkConfig.parse(ConfigProvider.fromEnvRecord(env)))

      assert.strictEqual(Result.isSuccess(parsed) ? parsed.success : "refused", expected)
    }))
})
