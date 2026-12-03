import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("RouteBreakdown", () => {
  it("ready: each venue with its share and its hops", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[
          { name: "Aerodrome pool", mark: "aerodrome", share: 70 },
          { name: "KyberSwap", mark: "kyberSwap", share: 30, path: ["USDC", "WETH", "NVDA"] }
        ]}
        arrived="0.2391 shares"
        gas="$0.02"
        gasPaidBy="sponsored"
      />
    )

    await expect.element(screen.getByRole("list", { name: "Venues" })).toHaveTextContent(
      "Aerodrome pool70%KyberSwapThrough WETH30%"
    )
  })

  it("ready: bluechip's fee, its rate and what it took", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", mark: "aerodrome", share: 100 }]}
        arrived="0.2391 shares"
        fee="0.30%, $0.15"
      />
    )

    await expect.element(screen.getByText("bluechip fee")).toBeVisible()
    await expect.element(screen.getByText("0.30%, $0.15")).toBeVisible()
  })

  it("ready: what arrived, alone", async () => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", mark: "aerodrome", share: 100 }]}
        arrived="0.2391 shares"
        gas="$0.02"
        gasPaidBy="sponsored"
      />
    )

    await expect.element(screen.getByRole("definition").first()).toHaveTextContent("0.2391 shares", {
      normalizeWhitespace: true
    })
    await expect.element(screen.getByText("was accepted", { exact: false })).not.toBeInTheDocument()
  })

  it.each(
    [
      { gasPaidBy: "sponsored", text: "$0.02, paid by bluechip" },
      { gasPaidBy: "usdc", text: "$0.02, paid from your cash" },
      { gasPaidBy: "account", text: "$0.02, paid from your account" }
    ] as const
  )("ready: gas $gasPaidBy reads \"$text\"", async ({ gasPaidBy, text }) => {
    const screen = await render(
      <RouteBreakdown
        venues={[{ name: "Aerodrome pool", mark: "aerodrome", share: 100 }]}
        arrived="0.2391 shares"
        gas="$0.02"
        gasPaidBy={gasPaidBy}
      />
    )

    await expect.element(screen.getByText(text)).toBeVisible()
  })

  it("ready: no gas row while its gas isn't counted", async () => {
    const screen = await render(
      <RouteBreakdown venues={[{ name: "Aerodrome pool", mark: "aerodrome", share: 100 }]} arrived="0.2391 shares" />
    )

    await expect.element(screen.getByText("Gas")).not.toBeInTheDocument()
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
