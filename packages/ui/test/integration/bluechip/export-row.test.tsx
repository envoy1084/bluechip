import { ExportRow } from "@bluechip/ui/bluechip/export-row"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("ExportRow", () => {
  it("building: says so", async () => {
    const screen = await render(
      <ExportRow kind="trades" format="csv" status="building" requestedAt="today at 9:41" />
    )

    expect(screen.container.textContent).toBe("Trades, CSVAsked for today at 9:41Building")
  })

  it("ready: links to the file until its link runs out", async () => {
    const screen = await render(
      <ExportRow
        kind="realisedPnl"
        format="json"
        taxYear={2026}
        status="ready"
        requestedAt="today at 9:41"
        href="https://files.example/export.json"
        expiresOn="7 December"
      />
    )

    await expect.element(screen.getByText("Asked for today at 9:41, ready until 7 December")).toBeVisible()
    await expect.element(screen.getByRole("link", { name: "Download Realised profit and loss for 2026, JSON" }))
      .toHaveAttribute("href", "https://files.example/export.json")
  })

  it("ready without a link: says it ran out", async () => {
    const screen = await render(<ExportRow kind="audit" format="csv" status="ready" requestedAt="on 1 November" />)

    expect(screen.container.textContent).toBe("Security log, CSVAsked for on 1 NovemberLink ran out")
  })

  it("failed: tries again from the keyboard", async () => {
    let retries = 0
    const screen = await render(
      <ExportRow
        kind="transfers"
        format="csv"
        status="failed"
        requestedAt="today at 9:41"
        onRetry={() => retries++}
      />
    )

    await expect.element(screen.getByText("Didn't build")).toBeVisible()
    screen.getByRole("button", { name: "Try again" }).element().focus()
    await userEvent.keyboard("{Enter}")
    expect(retries).toBe(1)
  })

  it("loading: is busy", async () => {
    const screen = await render(<ExportRow state="loading" />)

    await expect.element(screen.getByLabelText("Loading an export")).toHaveAttribute("aria-busy", "true")
  })
})
