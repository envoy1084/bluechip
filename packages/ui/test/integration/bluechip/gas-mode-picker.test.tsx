import { type GasMode, GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("GasModePicker", () => {
  it("ready: each mode in words", async () => {
    const screen = await render(
      <GasModePicker defaultValue="sponsoredFirst" budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }} />
    )

    await expect.element(screen.getByRole("radio", { name: "Sponsored, then your cash" })).toBeChecked()
    await expect.element(screen.getByRole("radio", { name: "Always from your cash" })).not.toBeChecked()
    await expect.element(screen.getByRole("radio", { name: "Sponsored only" })).not.toBeChecked()
  })

  it("ready: the month's sponsored budget left", async () => {
    const screen = await render(
      <GasModePicker defaultValue="sponsoredFirst" budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }} />
    )

    await expect.element(screen.getByRole("meter", { name: "Sponsored gas this month" })).toHaveAttribute(
      "aria-valuetext",
      "$0.60 of $2.00"
    )
    expect(screen.container.querySelector("[data-slot=usage-meter-note]")?.textContent).toBe("$1.40 left this month")
  })

  it("ready without a budget: only the modes, no meter", async () => {
    const screen = await render(<GasModePicker defaultValue="sponsoredFirst" />)

    await expect.element(screen.getByRole("radio", { name: "Sponsored, then your cash" })).toBeChecked()
    expect(screen.container.querySelector("[role=meter]")).toBeNull()
  })

  it("the down arrow moves the choice to the next mode", async () => {
    const chosen: Array<GasMode> = []
    const screen = await render(
      <GasModePicker
        defaultValue="sponsoredFirst"
        onValueChange={(mode) => chosen.push(mode)}
        budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }}
      />
    )

    await userEvent.click(screen.getByRole("radio", { name: "Sponsored, then your cash" }))
    await userEvent.keyboard("{ArrowDown}")

    await expect.element(screen.getByRole("radio", { name: "Always from your cash" })).toHaveFocus()
    expect(chosen).toStrictEqual(["usdcOnly"])
  })

  it("the arrows skip a mode the plan doesn't include", async () => {
    const screen = await render(
      <GasModePicker
        defaultValue="sponsoredFirst"
        allowed={["sponsoredFirst", "sponsoredOnly"]}
        budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }}
      />
    )

    await userEvent.click(screen.getByRole("radio", { name: "Sponsored, then your cash" }))
    await userEvent.keyboard("{ArrowDown}")

    await expect.element(screen.getByRole("radio", { name: "Sponsored only" })).toBeChecked()
    await expect.element(screen.getByRole("radio", { name: "Always from your cash" })).toHaveTextContent(
      "Always from your cashEvery trade pays its own gas from your cash (USDC). Your plan doesn't include it."
    )
  })

  it("loading: is busy", async () => {
    const screen = await render(
      <GasModePicker state="loading" budget={{ used: 0, limit: 2, resetsAt: "1 December" }} />
    )

    await expect.element(screen.getByRole("region", { name: "Who pays for gas" })).toHaveAttribute("aria-busy", "true")
  })

  it("without its heading: named for the card it sits in", async () => {
    const screen = await render(
      <GasModePicker
        heading={false}
        defaultValue="sponsoredFirst"
        budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }}
      />
    )

    await expect.element(screen.getByRole("radiogroup", { name: "Who pays for gas" })).toBeVisible()
    expect(screen.container.querySelector("h3")).toBeNull()
  })

  it("error: says nothing changed", async () => {
    const screen = await render(<GasModePicker state="error" budget={{ used: 0, limit: 2, resetsAt: "1 December" }} />)

    await expect.element(screen.getByText("We couldn't load your gas setting. Nothing about it changed.")).toBeVisible()
  })
})
