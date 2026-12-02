import { assert, describe, it } from "@effect/vitest"

import { devProcesses } from "../../commands/dev.ts"

describe("devProcesses", () => {
  it("on the devnet: the server routes without KyberSwap and 0x, whose live routes can't run there", () => {
    const server = devProcesses({ uikit: false, devnet: true }).find((app) => app.name === "server")

    assert.deepStrictEqual(server?.env, { AGGREGATORS_ENABLED: "false" })
  })

  it("on a fork of Base: the server keeps its own aggregator setting", () => {
    const server = devProcesses({ uikit: false, devnet: false }).find((app) => app.name === "server")

    assert.strictEqual(server?.env, undefined)
  })

  it("the component kit runs unless it's switched off", () => {
    assert.deepStrictEqual(devProcesses({ uikit: true, devnet: true }).map((app) => app.name), [
      "server",
      "web",
      "uikit"
    ])
  })
})
