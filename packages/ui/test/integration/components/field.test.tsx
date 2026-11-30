import { Field, FieldError, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Input } from "@bluechip/ui/components/input"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("FieldError", () => {
  it("shows the form's error for its field, in words", async () => {
    const screen = await render(
      <Form errors={{ stocks: "bluechip doesn't trade FOO." }}>
        <Field name="stocks">
          <FieldLabel>Stocks</FieldLabel>
          <Input defaultValue="FOO" />
          <FieldError />
        </Field>
      </Form>
    )

    await expect.element(screen.getByText("bluechip doesn't trade FOO.")).toBeVisible()
  })

  it("its own words win over the form's", async () => {
    const screen = await render(
      <Form errors={{ stocks: "bluechip doesn't trade FOO." }}>
        <Field name="stocks">
          <FieldLabel>Stocks</FieldLabel>
          <Input defaultValue="FOO" />
          <FieldError>Use symbols like NVDA.</FieldError>
        </Field>
      </Form>
    )

    await expect.element(screen.getByText("Use symbols like NVDA.")).toBeVisible()
  })
})
