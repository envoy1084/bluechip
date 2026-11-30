import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Button } from "@bluechip/ui/components/button"
import { Form } from "@bluechip/ui/components/field"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("AdminReasonField", () => {
  it("an empty reason stops the form and takes focus", async () => {
    let saves = 0
    const screen = await render(
      <Form onFormSubmit={() => saves++}>
        <AdminReasonField />
        <Button type="submit">Save</Button>
      </Form>
    )

    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    await expect.element(screen.getByRole("textbox", { name: "Reason" })).toHaveFocus()
    await expect.element(screen.getByText("Say why you're making this change.")).toBeVisible()
    expect(saves).toBe(0)
  })

  it("a reason of only spaces stops the form", async () => {
    let saves = 0
    const screen = await render(
      <Form onFormSubmit={() => saves++}>
        <AdminReasonField defaultValue="   " />
        <Button type="submit">Save</Button>
      </Form>
    )

    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(saves).toBe(0)
  })

  it("a reason lets the form submit", async () => {
    let saves = 0
    const screen = await render(
      <Form onFormSubmit={() => saves++}>
        <AdminReasonField />
        <Button type="submit">Save</Button>
      </Form>
    )

    await userEvent.type(screen.getByRole("textbox", { name: "Reason" }), "Asked for more agents for a demo")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(saves).toBe(1)
  })

  it("says where the reason goes", async () => {
    const screen = await render(<AdminReasonField />)

    await expect.element(screen.getByRole("textbox", { name: "Reason" })).toHaveAccessibleDescription(
      "Saved with the change in their security log. 0 / 500"
    )
  })
})
