import { AllocationBar, AllocationCompare, partsText } from "@bluechip/ui/bluechip/allocation-bar"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("partsText", () => {
  it.each([
    {
      name: "each part with its rounded share",
      parts: [{ id: "AAPL", label: "Apple", percent: 41.6 }, { id: "cash", label: "Cash", percent: 58.4 }],
      expected: "Apple 42%, Cash 58%"
    },
    {
      name: "a part at 0% left out",
      parts: [{ id: "AAPL", label: "Apple", percent: 100 }, { id: "cash", label: "Cash", percent: 0 }],
      expected: "Apple 100%"
    },
    { name: "nothing", parts: [], expected: "" }
  ])("$name", ({ expected, parts }) => {
    expect(partsText(parts)).toBe(expected)
  })
})

describe("AllocationBar", () => {
  it("a holding under its max says its weight and the max", async () => {
    const screen = await render(<AllocationBar weight={12} cap={25} label="Nvidia" />)

    await expect.element(screen.getByRole("meter", { name: "Nvidia" })).toHaveAttribute(
      "aria-valuetext",
      "12.0% of your money, max 25%"
    )
  })

  it("a holding over its max says by how much", async () => {
    const screen = await render(<AllocationBar weight={30} cap={25} label="Nvidia" />)

    await expect.element(screen.getByRole("meter", { name: "Nvidia" })).toHaveAttribute(
      "aria-valuetext",
      "30.0% of your money, 5.0% over your 25% max"
    )
  })

  it("a holding with a trade ahead says what it would be", async () => {
    const screen = await render(<AllocationBar weight={20} cap={25} projected={28} label="Nvidia" />)

    await expect.element(screen.getByRole("meter", { name: "Nvidia" })).toHaveAttribute(
      "aria-valuetext",
      "20.0% of your money now, would be 28.0%, your max is 25%"
    )
  })

  it("cash says the reserve kept", async () => {
    const screen = await render(<AllocationBar weight={40} cap={10} cash label="Cash" />)

    await expect.element(screen.getByRole("meter", { name: "Cash" })).toHaveAttribute(
      "aria-valuetext",
      "40.0% in cash, keep at least 10%"
    )
  })

  it("a mix says its shares as its name, after its label", async () => {
    const screen = await render(
      <AllocationBar
        label="Now"
        parts={[{ id: "NVDA", label: "Nvidia", percent: 30 }, { id: "cash", label: "Cash", percent: 70 }]}
      />
    )

    await expect.element(screen.getByRole("img", { name: "Now: Nvidia 30%, Cash 70%" })).toBeInTheDocument()
  })

  it("loading draws no meter", async () => {
    const screen = await render(<AllocationBar state="loading" weight={12} cap={25} label="Nvidia" />)

    expect(screen.container.querySelector("[role=meter]")).toBeNull()
  })
})

describe("AllocationCompare", () => {
  it("draws the mix now and after, and lists each part's shares", async () => {
    const screen = await render(
      <AllocationCompare
        changes={[
          { id: "NVDA", label: "Nvidia", before: 40, after: 30 },
          { id: "cash", label: "Cash", before: 60, after: 70 }
        ]}
      />
    )

    await expect.element(screen.getByRole("img", { name: "Now: Nvidia 40%, Cash 60%" })).toBeInTheDocument()
    await expect.element(screen.getByRole("img", { name: "After: Nvidia 30%, Cash 70%" })).toBeInTheDocument()
    await expect.element(screen.getByRole("listitem").first()).toHaveTextContent("Nvidia40%→to30%")
  })
})
