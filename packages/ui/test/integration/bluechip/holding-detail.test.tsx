import { HoldingDetail } from "@bluechip/ui/bluechip/holding-detail"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("HoldingDetail", () => {
  it("ready: the holding's shares", async () => {
    const screen = await render(
      <HoldingDetail symbol="NVDA" name="Nvidia" shares={2.5} price={180} dayChangePercent={1.2} weight={27} />
    )

    await expect.element(screen.getByText("2.5 shares", { exact: false })).toBeVisible()
  })

  it("loading: busy", async () => {
    const screen = await render(<HoldingDetail state="loading" />)

    await expect.element(screen.getByLabelText("Loading the holding")).toHaveAttribute("aria-busy", "true")
  })

  it("error: tries again", async () => {
    let retried = 0
    const screen = await render(<HoldingDetail state="error" onRetry={() => retried++} />)

    await expect.element(screen.getByText(/We couldn't load this holding/)).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(retried).toBe(1)
  })
})
