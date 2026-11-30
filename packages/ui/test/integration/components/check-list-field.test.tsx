import { CheckListField } from "@bluechip/ui/components/fields/check-list-field"
import { describe, expect, it } from "@effect/vitest"
import { useState } from "react"
import { render } from "vitest-browser-react"

const OPTIONS = [
  { value: "pool", label: "Pool", description: "In one pool." },
  { value: "kyber", label: "KyberSwap", note: "Adds a fair price too." },
  { value: "zeroEx", label: "0x", disabled: true }
] as const

function Picker() {
  const [picked, setPicked] = useState<ReadonlyArray<string>>(["pool"])
  return (
    <CheckListField
      label="Venues"
      value={picked}
      options={OPTIONS}
      onChange={(option, checked) =>
        setPicked((current) => checked ? [...current, option] : current.filter((each) => each !== option))}
    />
  )
}

describe("CheckListField", () => {
  it("checks the picked options", async () => {
    const screen = await render(<Picker />)

    await expect.element(screen.getByRole("checkbox", { name: /Pool/u })).toBeChecked()
    await expect.element(screen.getByRole("checkbox", { name: /KyberSwap/u })).not.toBeChecked()
  })

  it("picks an option by its row", async () => {
    const screen = await render(<Picker />)

    await screen.getByText("KyberSwap").click()

    await expect.element(screen.getByRole("checkbox", { name: /KyberSwap/u })).toBeChecked()
  })

  it("keeps a disabled option as it is", async () => {
    const screen = await render(<Picker />)

    await expect.element(screen.getByRole("checkbox", { name: /0x/u })).toBeDisabled()
  })

  it("says its problem", async () => {
    const screen = await render(
      <CheckListField label="Venues" value={[]} options={OPTIONS} problem="Pick one." onChange={() => {}} />
    )

    await expect.element(screen.getByRole("group", { name: "Venues" })).toHaveAccessibleDescription("Pick one.")
  })
})
