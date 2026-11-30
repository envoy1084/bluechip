import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("PlanCard", () => {
  it("ready: names the plan and what it includes", async () => {
    const screen = await render(
      <PlanCard name="Free" includes={["3 agents", "50 automation runs a day", "Telegram"]} />
    )

    await expect.element(screen.getByRole("heading", { name: "Free" })).toBeVisible()
    await expect.element(screen.getByRole("list", { name: "What it includes" })).toHaveTextContent(
      "3 agents50 automation runs a dayTelegram"
    )
  })

  it("ready: a change for you alone", async () => {
    const screen = await render(
      <PlanCard name="Free" includes={["5 agents"]} note="Support raised your agents to 5 until 1 March." />
    )

    await expect.element(screen.getByText("Support raised your agents to 5 until 1 March.")).toBeVisible()
  })

  it("someone else's: says whose", async () => {
    const screen = await render(<PlanCard whose="Their plan" name="Free" includes={["3 agents"]} />)

    await expect.element(screen.getByRole("region", { name: "Their plan" })).toHaveTextContent("Their planFree3 agents")
  })

  it("loading: is busy", async () => {
    const screen = await render(<PlanCard state="loading" name="" includes={[]} />)

    await expect.element(screen.getByRole("region", { name: "Your plan" })).toHaveAttribute("aria-busy", "true")
  })

  it("error: says the limits still apply", async () => {
    const screen = await render(<PlanCard state="error" name="" includes={[]} onRetry={() => {}} />)

    await expect.element(screen.getByText("We couldn't load your plan. Your limits still apply as before."))
      .toBeVisible()
    await expect.element(screen.getByRole("button", { name: "Try again" })).toBeVisible()
  })
})
