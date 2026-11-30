import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("UsageList", () => {
  it("ready: a daily meter with what's left", async () => {
    const screen = await render(
      <UsageList
        items={[{ id: "runs", label: "Automation runs", used: 12, limit: 50, period: "day", resetsAt: "01:00" }]}
      />
    )

    await expect.element(screen.getByRole("meter", { name: "Automation runs" })).toHaveAttribute(
      "aria-valuetext",
      "12 of 50"
    )
    expect(screen.getByRole("listitem").element().textContent).toBe("Automation runs12 of 5038 left today")
  })

  it("ready: daily and monthly meters say when each resets once, under the list", async () => {
    const screen = await render(
      <UsageList
        items={[
          { id: "runs", label: "Automation runs", used: 12, limit: 50, period: "day", resetsAt: "01:00" },
          { id: "exports", label: "Exports", used: 1, limit: 5, period: "month", resetsAt: "1 December" }
        ]}
      />
    )

    await expect.element(screen.getByText("Daily limits reset at 01:00, monthly ones at 1 December.")).toBeVisible()
  })

  it("ready: a monthly meter used up says when it resets", async () => {
    const screen = await render(
      <UsageList
        items={[{ id: "exports", label: "Exports", used: 5, limit: 5, period: "month", resetsAt: "1 December" }]}
      />
    )

    expect(screen.getByRole("listitem").element().textContent).toBe("Exports5 of 5Limit reached. Resets at 1 December.")
  })

  it("ready: no limit says so", async () => {
    const screen = await render(
      <UsageList
        items={[{ id: "turns", label: "Assistant replies", used: 7, limit: null, period: "day", resetsAt: "01:00" }]}
      />
    )

    expect(screen.getByRole("listitem").element().textContent).toBe("Assistant replies7 todayNo limit")
  })

  it("no items: says nothing is counted yet", async () => {
    const screen = await render(<UsageList items={[]} />)

    await expect.element(screen.getByText("Nothing counted yet. Your use shows here as you go.")).toBeVisible()
  })

  it("loading: is busy", async () => {
    const screen = await render(<UsageList items={[]} state="loading" />)

    await expect.element(screen.getByRole("region", { name: "Your usage" })).toHaveAttribute("aria-busy", "true")
  })

  it("error: says the limits still apply", async () => {
    const screen = await render(<UsageList items={[]} state="error" />)

    await expect.element(screen.getByText("We couldn't load your usage. Your limits still apply as before."))
      .toBeVisible()
  })
})
