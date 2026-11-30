import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("RouteBreakdown", () => {
  it("ready: each venue with its share and its hops", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 70 }, { name: "Kyber", share: 30, path: ["USDC", "WETH", "NVDA"] }]}
        arrived="0.2391 NVDA"
        gas="$0.02"
        gasPaidBy="sponsored"
        reason="It brought the most after gas."
      />
    )

    await expect.element(screen.getByRole("list", { name: "Venues" })).toHaveTextContent(
      "Aerodrome pool70%Kyber30%Through WETH"
    )
  })

  it("ready: what arrived against the least it would take", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 100 }]}
        arrived="0.2391 NVDA"
        minimum="0.2379 NVDA"
        gas="$0.02"
        gasPaidBy="sponsored"
        reason="It brought the most after gas."
      />
    )

    await expect.element(screen.getByRole("definition").first()).toHaveTextContent(
      "0.2391 NVDAAt least 0.2379 NVDA was accepted"
    )
  })

  it("ready: sponsored gas is paid by bluechip", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 100 }]}
        arrived="0.2391 NVDA"
        gas="$0.02"
        gasPaidBy="sponsored"
        reason="It brought the most after gas."
      />
    )

    await expect.element(screen.getByText("$0.02, paid by bluechip")).toBeVisible()
  })

  it("ready: gas in USDC is paid from your cash", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 100 }]}
        arrived="0.2391 NVDA"
        gas="$0.03"
        gasPaidBy="usdc"
        reason="It brought the most after gas."
      />
    )

    await expect.element(screen.getByText("$0.03, paid from your cash")).toBeVisible()
  })

  it("ready: no gas row while its gas isn't counted", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 100 }]}
        arrived="0.2391 NVDA"
        reason="It brought the most after gas."
      />
    )

    await expect.element(screen.getByText("Gas")).not.toBeInTheDocument()
  })

  it("ready: says why this route", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", share: 100 }]}
        arrived="0.2391 NVDA"
        gas="$0.02"
        gasPaidBy="sponsored"
        reason="It was the only venue that quoted."
      />
    )

    await expect.element(screen.getByText("Why this route: It was the only venue that quoted.")).toBeVisible()
  })

  it("loading: is busy", async () => {
    const screen = await render(<RouteBreakdown state="loading" />)

    await expect.element(screen.getByRole("region", { name: "How it was routed" })).toHaveAttribute(
      "aria-busy",
      "true"
    )
  })

  it("error: says the trade itself is done", async () => {
    const screen = await render(<RouteBreakdown state="error" onRetry={() => {}} />)

    await expect.element(screen.getByText("We couldn't load how this trade was routed. The trade itself is done."))
      .toBeVisible()
    await expect.element(screen.getByRole("button", { name: "Try again" })).toBeVisible()
  })
})
