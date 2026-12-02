import { assert, describe, it } from "@effect/vitest"
import { gzipSync } from "node:zlib"
import { unzipOtlp } from "../../../../src/platform/telemetry/TelemetryProxy.ts"

describe("unzipOtlp", () => {
  it("a body sent plain: as it is", () => {
    assert.deepStrictEqual(unzipOtlp(new Uint8Array([1, 2, 3]), false, 2), new Uint8Array([1, 2, 3]))
  })

  it("a gzipped body within the limit: unzipped", () => {
    assert.deepStrictEqual(
      new TextDecoder().decode(unzipOtlp(gzipSync("{\"resourceSpans\":[]}"), true, 1024) as Uint8Array),
      "{\"resourceSpans\":[]}"
    )
  })

  it("a gzip bomb (10 KiB that unzips to 10 MiB): too large", () => {
    assert.strictEqual(unzipOtlp(gzipSync(new Uint8Array(10 * 1024 * 1024)), true, 4 * 1024 * 1024), "tooLarge")
  })

  it("a body that isn't gzip: invalid", () => {
    assert.strictEqual(unzipOtlp(new TextEncoder().encode("not gzip"), true, 1024), "invalid")
  })
})
