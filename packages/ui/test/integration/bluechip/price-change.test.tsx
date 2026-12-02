import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("PriceChange", () => {
  it.each([
    { name: "a rise", value: 1.82, amount: 220.4, expected: "up" },
    { name: "a fall", value: -0.5, amount: -12, expected: "down" },
    {
      name: "cents on a large total, its percent 0.00: the way its dollars went",
      value: 0.003,
      amount: 0.03,
      expected: "up"
    },
    { name: "no amount, a percent that rounds to 0.00: flat", value: 0.003, amount: undefined, expected: "flat" },
    { name: "nothing moved: flat", value: 0, amount: 0, expected: "flat" }
  ])("$name", async ({ amount, expected, value }) => {
    const screen = await render(<PriceChange value={value} {...(amount === undefined ? {} : { amount })} />)

    expect(screen.container.querySelector("[data-slot=price-change]")?.getAttribute("data-direction")).toBe(expected)
  })
})
