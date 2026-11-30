import { UsageMeter } from "@bluechip/ui/bluechip/usage-meter"
import { formatDollars } from "@bluechip/ui/lib/agent-limits"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("UsageMeter", () => {
  it("a bar with room says what's left today", async () => {
    const screen = await render(
      <UsageMeter label="Spent today" used={140} limit={200} format={formatDollars} resetsAt="midnight UTC" />
    )

    await expect.element(screen.getByRole("meter", { name: "Spent today" })).toHaveAttribute(
      "aria-valuetext",
      "$140 of $200"
    )
    expect(screen.container.querySelector("[data-slot=usage-meter-note]")?.textContent).toBe("$60 left today")
  })

  it("a bar used up says when it resets", async () => {
    const screen = await render(
      <UsageMeter label="Spent today" used={200} limit={200} format={formatDollars} resetsAt="midnight UTC" />
    )

    await expect.element(screen.getByText("Limit reached. Resets at midnight UTC.")).toBeVisible()
  })

  it("a bar with no limit says so and draws no bar", async () => {
    const screen = await render(<UsageMeter label="Trades today" used={4} limit={null} />)

    await expect.element(screen.getByText("No limit")).toBeVisible()
    expect(screen.container.querySelector("[data-slot=usage-bar]")).toBeNull()
  })

  it("a monthly bar says what's left this month", async () => {
    const screen = await render(<UsageMeter label="Exports" used={2} limit={5} period="this month" />)

    expect(screen.container.querySelector("[data-slot=usage-meter-note]")?.textContent).toBe("3 left this month")
  })

  it("a compact bar without a label is decoration", async () => {
    const screen = await render(<UsageMeter compact used={1} limit={4} />)

    expect(screen.container.querySelector("[role=meter]")).toBeNull()
  })

  it("a compact bar with a label is a meter", async () => {
    const screen = await render(<UsageMeter compact label="Spent today" used={1} limit={4} valueText="$1 of $4" />)

    await expect.element(screen.getByRole("meter", { name: "Spent today" })).toHaveAttribute(
      "aria-valuetext",
      "$1 of $4"
    )
  })

  it("a ring names its amount against its limit", async () => {
    const screen = await render(<UsageMeter variant="ring" label="Trades today" used={3} limit={5} />)

    await expect.element(screen.getByRole("img", { name: "Trades today: 3 of 5" })).toBeInTheDocument()
  })

  it("a dial says the share used and the day gone", async () => {
    const screen = await render(
      <UsageMeter variant="dial" label="Daily budget" used={140} limit={200} dayGone={0.5} format={formatDollars} />
    )

    await expect.element(screen.getByText("Daily budget: $140 of $200 used.")).toBeInTheDocument()
    await expect.element(screen.getByText("Used 70%")).toBeVisible()
    await expect.element(screen.getByText("Day gone 50%")).toBeVisible()
  })

  it("loading reads its label", async () => {
    const screen = await render(<UsageMeter state="loading" label="Spent today" used={0} limit={200} />)

    await expect.element(screen.getByText("Loading spent today")).toBeInTheDocument()
  })
})
