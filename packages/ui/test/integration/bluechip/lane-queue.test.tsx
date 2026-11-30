import { LaneQueue } from "@bluechip/ui/bluechip/lane-queue"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("LaneQueue", () => {
  it("ready: each trade in order with where it stands", async () => {
    const screen = await render(
      <LaneQueue
        agentName="Tech picker"
        trades={[
          { id: "1", title: "Buy $50 of Nvidia", status: "sending" },
          {
            id: "2",
            title: "Sell $20 of Tesla",
            status: "waiting",
            detail: "Waiting for cash, tries again at 2:15 PM"
          },
          { id: "3", title: "Buy $10 of Apple", status: "queued" }
        ]}
      />
    )

    const rows = screen.getByRole("listitem")
    await expect.element(rows.nth(0)).toHaveTextContent("1Buy $50 of NvidiaSending")
    await expect.element(rows.nth(1)).toHaveTextContent(
      "2Sell $20 of TeslaWaiting for cash, tries again at 2:15 PMWaiting"
    )
    await expect.element(rows.nth(2)).toHaveTextContent("3Buy $10 of AppleNext")
  })

  it("ready: a trade Base is confirming", async () => {
    const screen = await render(
      <LaneQueue agentName="Tech picker" trades={[{ id: "1", title: "Buy $50 of Nvidia", status: "confirming" }]} />
    )

    await expect.element(screen.getByRole("listitem")).toHaveTextContent("1Buy $50 of NvidiaConfirming")
  })

  it("no trades: says nothing is in line", async () => {
    const screen = await render(<LaneQueue agentName="Tech picker" trades={[]} />)

    await expect.element(screen.getByRole("region", { name: "Tech picker's trades in line" })).toHaveTextContent(
      "Nothing in line. New trades go out as soon as they're decided."
    )
  })

  it("loading: is busy", async () => {
    const screen = await render(<LaneQueue agentName="Tech picker" trades={[]} state="loading" />)

    await expect.element(screen.getByRole("region", { name: "Tech picker's trades in line" })).toHaveAttribute(
      "aria-busy",
      "true"
    )
  })

  it("error: says the trades carry on", async () => {
    const screen = await render(<LaneQueue agentName="Tech picker" trades={[]} state="error" />)

    await expect.element(screen.getByText("We couldn't load this agent's trades. They carry on without this page."))
      .toBeVisible()
  })
})
