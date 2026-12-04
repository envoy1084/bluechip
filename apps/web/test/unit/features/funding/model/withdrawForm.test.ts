import { assert, describe, it } from "@effect/vitest"
import {
  withdrawAmountSchema,
  withdrawRecipientSchema
} from "../../../../../src/features/funding/model/withdrawForm.ts"

const issuesOf = (result: unknown) =>
  (result as { readonly issues?: ReadonlyArray<{ readonly message: string }> }).issues?.map((issue) => issue.message) ??
    []

describe("withdrawRecipientSchema", () => {
  it.each([
    { name: "empty, while typing starts", text: "", expected: [] },
    { name: "a Base address", text: "0x91c4000000000000000000000000000000c077aE", expected: [] },
    {
      name: "a Base address with spaces around it",
      text: " 0x91c4000000000000000000000000000000c077aE ",
      expected: []
    },
    {
      name: "one character short",
      text: "0x91c4000000000000000000000000000000c077a",
      expected: ["That isn't a Base address: 0x and 40 letters or digits."]
    },
    {
      name: "not hex",
      text: "0x91c4000000000000000000000000000000c077aZ",
      expected: ["That isn't a Base address: 0x and 40 letters or digits."]
    },
    { name: "a bare handle", text: "bob", expected: [] },
    { name: "a name", text: "vitalik.eth", expected: [] },
    {
      name: "neither: spaces inside",
      text: "bob smith",
      expected: ["That isn't an address or a name. Try 0x… or a name like bob.bchip.eth."]
    }
  ])("$name", ({ expected, text }) => {
    assert.deepStrictEqual(issuesOf(withdrawRecipientSchema["~standard"].validate(text)), expected)
  })
})

describe("withdrawAmountSchema", () => {
  const cash = BigInt(250_000_000)

  it.each([
    { name: "nothing yet", amount: null, expected: [] },
    { name: "all the cash", amount: BigInt(250_000_000), expected: [] },
    { name: "a cent over", amount: BigInt(250_010_000), expected: ["Lower the amount."] }
  ])("$name", ({ amount, expected }) => {
    assert.deepStrictEqual(issuesOf(withdrawAmountSchema(cash)["~standard"].validate(amount)), expected)
  })
})
