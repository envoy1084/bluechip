import { MoneyCard, PortfolioSummary } from "@bluechip/ui/bluechip/portfolio-summary"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("MoneyCard", () => {
  it("ready: your money and today's move", async () => {
    const screen = await render(<MoneyCard value={1250.5} dayChange={12.25} dayChangePercent={0.99} />)

    await expect.element(screen.getByRole("heading", { name: "Your money" })).toBeVisible()
  })

  it("loading: busy, in the card's shape", async () => {
    const screen = await render(<MoneyCard state="loading" />)

    await expect.element(screen.getByLabelText("Loading your money")).toHaveAttribute("aria-busy", "true")
  })

  it("error: says your money is safe, and tries again", async () => {
    let retried = 0
    const screen = await render(<MoneyCard state="error" onRetry={() => retried++} />)

    await expect.element(screen.getByText(/Your money is safe, only this view didn't load/)).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(retried).toBe(1)
  })
})

describe("PortfolioSummary", () => {
  it("loading: busy, in the summary's shape", async () => {
    const screen = await render(<PortfolioSummary state="loading" />)

    await expect.element(screen.getByLabelText("Loading your money")).toHaveAttribute("aria-busy", "true")
  })

  it("error: tries again", async () => {
    let retried = 0
    const screen = await render(<PortfolioSummary state="error" onRetry={() => retried++} />)

    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(retried).toBe(1)
  })
})
