import { PlanOption } from "@bluechip/ui/bluechip/plan-option"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("PlanOption", () => {
  it("a paid plan: its price, its fee and what it includes", async () => {
    const screen = await render(
      <PlanOption
        name="Plus"
        price={7.5}
        per="a month"
        feeRate="0.15%"
        includes={["5 agents", "$5.00 of sponsored gas a month"]}
      />
    )

    await expect.element(screen.getByText("$7.50", { exact: true })).toBeInTheDocument()
    await expect.element(screen.getByText("0.15%")).toBeVisible()
    await expect.element(screen.getByRole("list", { name: "What Plus includes" })).toHaveTextContent(
      "5 agents$5.00 of sponsored gas a month"
    )
  })

  it("Free: no price, its badge and its action", async () => {
    const screen = await render(
      <PlanOption
        name="Free"
        price={null}
        feeRate="0.30%"
        includes={["2 agents"]}
        badge="Your plan"
        action={<button type="button">Keep Free</button>}
      />
    )

    await expect.element(screen.getByText("Free", { exact: true }).last()).toBeVisible()
    await expect.element(screen.getByText("Your plan")).toBeVisible()
    await expect.element(screen.getByRole("button", { name: "Keep Free" })).toBeVisible()
  })

  it("loading: busy while the plans are read", async () => {
    const screen = await render(<PlanOption state="loading" name="Pro" price={29} feeRate="0.05%" includes={[]} />)

    await expect.element(screen.getByRole("article", { name: "Pro" })).toHaveAttribute("aria-busy", "true")
  })
})
