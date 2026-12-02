import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("PasskeyButton", () => {
  it("a rejection: says the method didn't work, and asks to try again", async () => {
    const screen = await render(
      <PasskeyButton doneLabel="Sent" onAuthenticate={() => Promise.reject(new Error("closed"))}>
        Approve with Face ID
      </PasskeyButton>
    )

    await userEvent.click(screen.getByRole("button", { name: "Approve with Face ID" }))

    await expect.element(screen.getByText("Face ID didn't work. Try again.")).toBeVisible()
    await expect.element(screen.getByRole("button", { name: "Try Face ID again" })).toBeVisible()
  })

  it("a rejection with the caller's own words", async () => {
    const screen = await render(
      <PasskeyButton
        doneLabel="Sent"
        errorMessage="The server said no."
        onAuthenticate={() => Promise.reject(new Error("refused"))}
      >
        Approve with Face ID
      </PasskeyButton>
    )

    await userEvent.click(screen.getByRole("button", { name: "Approve with Face ID" }))

    await expect.element(screen.getByText("The server said no.")).toBeVisible()
    await expect.element(screen.getByText("Face ID didn't work. Try again.")).not.toBeInTheDocument()
  })

  it("a rejection the caller shows itself: no line of its own", async () => {
    const screen = await render(
      <PasskeyButton doneLabel="Sent" errorMessage={null} onAuthenticate={() => Promise.reject(new Error("refused"))}>
        Approve with Face ID
      </PasskeyButton>
    )

    await userEvent.click(screen.getByRole("button", { name: "Approve with Face ID" }))

    await expect.element(screen.getByRole("button", { name: "Try Face ID again" })).toBeVisible()
    await expect.element(screen.getByText("Face ID didn't work. Try again.")).not.toBeInTheDocument()
  })

  it("a success: says what was done", async () => {
    const screen = await render(
      <PasskeyButton doneLabel="Sent" onAuthenticate={() => Promise.resolve()}>Approve with Face ID</PasskeyButton>
    )

    await userEvent.click(screen.getByRole("button", { name: "Approve with Face ID" }))

    await expect.element(screen.getByRole("button", { name: "Sent" })).toBeVisible()
  })
})
