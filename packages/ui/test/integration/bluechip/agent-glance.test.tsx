import { AgentGlance } from "@bluechip/ui/bluechip/agent-glance"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("AgentGlance", () => {
  it("card: its stocks, direction, numbers and each rule once, under its title", async () => {
    const screen = await render(
      <AgentGlance
        stocks={["NVDA", "AAPL"]}
        direction="Buys and sells"
        stats={[{ label: "A day", value: "$500" }]}
        rules={[
          { kind: "can", text: "Trade through Aerodrome" },
          { kind: "never", text: "Never put over 30% of your money in one stock" }
        ]}
        footer="Not locked yet"
      />
    )

    await expect.element(screen.getByRole("heading", { name: "At a glance" })).toBeVisible()
    await expect.element(screen.getByRole("list", { name: "Its stocks" })).toHaveTextContent("NVDAAAPL")
    await expect.element(screen.getByText("Buys and sells")).toBeVisible()
    await expect.element(screen.getByRole("definition")).toHaveTextContent("$500")
    await expect.element(screen.getByRole("list", { name: "It can", exact: true })).toHaveTextContent(
      "Trade through Aerodrome"
    )
    await expect.element(screen.getByRole("list", { name: "It can never" })).toHaveTextContent(
      "Never put over 30% of your money in one stock"
    )
    await expect.element(screen.getByText("Not locked yet")).toBeVisible()
  })

  it("well, in chat: no title of its own", async () => {
    const screen = await render(<AgentGlance tone="well" stocks={["NVDA"]} stats={[]} rules={[]} />)

    expect(screen.container.querySelector("h3")).toBeNull()
  })

  it("no stocks yet: says so", async () => {
    const screen = await render(<AgentGlance stocks={[]} stats={[]} rules={[]} />)

    await expect.element(screen.getByText("No stocks yet. Pick the ones it may trade.")).toBeVisible()
  })
})
