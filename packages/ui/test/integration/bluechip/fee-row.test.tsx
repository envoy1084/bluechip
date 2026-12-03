import { FeeRow } from "@bluechip/ui/bluechip/fee-row"
import { OrderPreview } from "@bluechip/ui/bluechip/order-preview"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("FeeRow", () => {
  it("ready: the rate and what it takes", async () => {
    const screen = await render(
      <OrderPreview>
        <FeeRow rate="0.30%" amount="$0.15" />
      </OrderPreview>
    )

    await expect.element(screen.getByRole("definition")).toHaveTextContent("0.30%, $0.15")
  })

  it("rate: the rate alone when the amount isn't known", async () => {
    const screen = await render(
      <OrderPreview>
        <FeeRow state="rate" rate="0.15%" />
      </OrderPreview>
    )

    await expect.element(screen.getByRole("definition")).toHaveTextContent("0.15% of the trade")
  })

  it("loading: a shimmer while the trade is routed", async () => {
    const screen = await render(
      <OrderPreview>
        <FeeRow state="loading" rate="0.30%" />
      </OrderPreview>
    )

    await expect.element(screen.getByLabelText("Working out the fee")).toBeInTheDocument()
  })
})
