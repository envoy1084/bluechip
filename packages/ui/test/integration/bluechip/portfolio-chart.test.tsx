import { PortfolioChart } from "@bluechip/ui/bluechip/portfolio-chart"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("PortfolioChart", () => {
  it.each([
    {
      name: "a first deposit of $10: no gain",
      points: [{ value: 0, deposited: 0 }, { value: 10, deposited: 10 }],
      expected: { direction: "flat", amount: "$0.00" }
    },
    {
      name: "$10 deposited, then worth $9.99: down a cent",
      points: [{ value: 0, deposited: 0 }, { value: 10, deposited: 10 }, { value: 9.99, deposited: 10 }],
      expected: { direction: "down", amount: "−$0.01" }
    },
    {
      name: "$100 grown to $105, then $50 withdrawn: up $5",
      points: [{ value: 100, deposited: 100 }, { value: 105, deposited: 100 }, { value: 55, deposited: 50 }],
      expected: { direction: "up", amount: "+$5.00" }
    }
  ])("$name", async ({ expected, points }) => {
    const ranges = [{
      id: "1M",
      description: "Past 30 days",
      points: points.map((point, index) => ({ ...point, label: `Point ${index}` }))
    }]
    const screen = await render(<PortfolioChart ranges={ranges} />)
    const change = screen.container.querySelector("[data-slot=price-change]")

    expect({
      direction: change?.getAttribute("data-direction"),
      amount: change?.textContent?.includes(expected.amount)
    })
      .toEqual({ direction: expected.direction, amount: true })
  })
})
