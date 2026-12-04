import { primaryNameCall } from "@bluechip/chain/ens/PrimaryName"
import { assert, describe, it } from "@effect/vitest"
import { decodeFunctionData, parseAbi } from "viem"

describe("primaryNameCall", () => {
  it("setName with the name, to the registrar", () => {
    const call = primaryNameCall("0x0000000000D8e504002cC26E3Ec46D81971C1664", "alice.bchip.eth")

    const decoded = decodeFunctionData({
      abi: parseAbi(["function setName(string name) returns (bytes32)"]),
      data: call.data
    })

    assert.deepStrictEqual([call.to, decoded.functionName, decoded.args], [
      "0x0000000000D8e504002cC26E3Ec46D81971C1664",
      "setName",
      ["alice.bchip.eth"]
    ])
  })
})
