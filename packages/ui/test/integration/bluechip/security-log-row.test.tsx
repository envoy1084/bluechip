import { SecurityLogRow } from "@bluechip/ui/bluechip/security-log-row"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("SecurityLogRow", () => {
  it("allowed: what happened, who, from where and when", async () => {
    const screen = await render(
      <SecurityLogRow
        summary="Added a recovery key"
        actor="You"
        via="on the web"
        device="Safari on Mac"
        at="Today at 9:41"
        outcome="allowed"
      />
    )

    expect(screen.container.textContent).toBe("Added a recovery keyYou on the web, Safari on Mac, Today at 9:41")
  })

  it("refused: says so, with why", async () => {
    const screen = await render(
      <SecurityLogRow
        summary="Bought $300 of Nvidia"
        actor="Tech picker"
        at="Today at 9:41"
        outcome="refused"
        reason="Over its daily budget"
      />
    )

    expect(screen.container.textContent).toBe(
      "Bought $300 of NvidiaTech picker, Today at 9:41Over its daily budgetRefused"
    )
  })

  it("failed: says it didn't go through", async () => {
    const screen = await render(
      <SecurityLogRow
        summary="Paused Tech picker"
        actor="You"
        via="in Telegram"
        at="Yesterday at 18:02"
        outcome="failed"
      />
    )

    expect(screen.container.textContent).toBe("Paused Tech pickerYou in Telegram, Yesterday at 18:02Didn't go through")
  })

  it("loading: is busy", async () => {
    const screen = await render(<SecurityLogRow state="loading" />)

    await expect.element(screen.getByLabelText("Loading an entry")).toHaveAttribute("aria-busy", "true")
  })
})
