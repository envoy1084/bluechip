import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("LimitNotice", () => {
  it("a meter says what was used and when it resets", async () => {
    const screen = await render(
      <LimitNotice resetsAt="01:00">You've used your 50 automation runs today.</LimitNotice>
    )

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "You've reached your plan's limitYou've used your 50 automation runs today.Resets at 01:00"
    )
  })

  it("a count says no reset", async () => {
    const screen = await render(
      <LimitNotice title="No room for another agent">You have 3 agents, the most your plan allows.</LimitNotice>
    )

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "No room for another agentYou have 3 agents, the most your plan allows."
    )
  })

  it("names the plan that allows more", async () => {
    const screen = await render(
      <LimitNotice title="No more agents on your plan" lift="Plus allows 5 agents.">
        You have 2 agents, the most your plan allows.
      </LimitNotice>
    )

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "No more agents on your planYou have 2 agents, the most your plan allows.Plus allows 5 agents."
    )
  })

  it("shows its action", async () => {
    const screen = await render(
      <LimitNotice action={<a href="/settings/plan">See your plan</a>}>
        You have 3 agents, the most your plan allows.
      </LimitNotice>
    )

    await expect.element(screen.getByRole("link", { name: "See your plan" })).toBeVisible()
  })
})
