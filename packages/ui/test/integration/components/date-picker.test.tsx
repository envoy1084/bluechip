import { DatePicker } from "@bluechip/ui/components/date-picker"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("DatePicker", () => {
  it("a day picked: the trigger says it in words", async () => {
    const screen = await render(<DatePicker aria-label="From" value="2026-12-27" onValueChange={() => {}} />)

    await expect.element(screen.getByRole("button", { name: "From" })).toHaveTextContent("Sun 27 Dec 2026")
  })

  it("no day yet: the trigger shows its placeholder", async () => {
    const screen = await render(<DatePicker aria-label="From" placeholder="From" value="" onValueChange={() => {}} />)

    await expect.element(screen.getByRole("button", { name: "From" })).toHaveTextContent("From")
  })

  it("no day yet: opening marks no day picked, and a day can be picked", async () => {
    const picked: Array<string> = []
    const screen = await render(
      <DatePicker
        aria-label="From"
        value=""
        min="2026-12-01"
        max="2026-12-31"
        onValueChange={(day) => picked.push(day)}
      />
    )

    await screen.getByRole("button", { name: "From" }).click()
    expect(document.querySelectorAll("[aria-pressed=true]").length).toBe(0)
    await screen.getByRole("button", { name: "Tuesday 15 December 2026" }).click()

    expect(picked).toEqual(["2026-12-15"])
  })
})
