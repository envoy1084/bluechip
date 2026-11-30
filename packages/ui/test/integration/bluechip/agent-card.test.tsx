import { AgentCard } from "@bluechip/ui/bluechip/agent-card"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

const ignore = () => {}

describe("AgentCard", () => {
  it("list: names the agent with its last action", async () => {
    const screen = await render(
      <AgentCard
        agent={{
          id: "agent-1",
          name: "Tech picker",
          description: "Buys the dip in big tech",
          state: "active",
          limits: {
            stocks: ["NVDA"],
            mode: "buy-and-sell",
            dailySpend: 250,
            maxPerTrade: 100,
            maxInOneStock: 25,
            cashReserve: 10,
            approveAbove: 100
          },
          spentToday: 40,
          lockedUntil: "21 Feb"
        }}
        lastAction="Bought $40 of Nvidia at 9:41"
      />
    )

    await expect.element(screen.getByRole("heading", { name: "Tech picker" })).toBeVisible()
    await expect.element(screen.getByText("Last: Bought $40 of Nvidia at 9:41")).toBeVisible()
  })

  it("glance: lists its stocks, its direction and its numbers", async () => {
    const screen = await render(
      <AgentCard
        layout="glance"
        stocks={["NVDA", "AAPL"]}
        direction="Buys only"
        stats={[{ label: "A day", value: "$250" }]}
      />
    )

    await expect.element(screen.getByRole("list", { name: "Its stocks" })).toHaveTextContent("NVDAAAPL")
    await expect.element(screen.getByText("Buys only")).toBeVisible()
    await expect.element(screen.getByRole("definition")).toHaveTextContent("$250")
  })

  it("glance: with no stocks says so", async () => {
    const screen = await render(<AgentCard layout="glance" stocks={[]} stats={[]} />)

    await expect.element(screen.getByText("No stocks yet")).toBeVisible()
  })

  it("control: asks before pausing, and confirms on Enter", async () => {
    let confirmed = 0
    const screen = await render(
      <AgentCard
        layout="control"
        action="pause"
        agentName="Tech picker"
        status="pending"
        busy={null}
        onConfirm={() => confirmed++}
        onDismiss={ignore}
      />
    )

    await expect.element(screen.getByText("It stops trading right away. Nothing is sold.")).toBeVisible()
    screen.getByRole("button", { name: "Pause Tech picker" }).element().focus()
    await userEvent.keyboard("{Enter}")
    expect(confirmed).toBe(1)
  })

  it("control: once applied, says it's done", async () => {
    const screen = await render(
      <AgentCard
        layout="control"
        action="resume"
        agentName="Tech picker"
        status="applied"
        busy={null}
        onConfirm={ignore}
        onDismiss={ignore}
      />
    )

    await expect.element(screen.getByText("Tech picker is trading again")).toBeVisible()
  })

  it("control: dismissed, says nothing changed", async () => {
    const screen = await render(
      <AgentCard
        layout="control"
        action="pauseAll"
        agentName={null}
        status="dismissed"
        busy={null}
        onConfirm={ignore}
        onDismiss={ignore}
      />
    )

    await expect.element(screen.getByText("You left it as it was.")).toBeVisible()
  })

  it("loading: is busy and says what it loads", async () => {
    const screen = await render(<AgentCard state="loading" />)

    await expect.element(screen.getByLabelText("Loading the agent")).toHaveAttribute("aria-busy", "true")
  })
})
