import { AnswerRating } from "@bluechip/ui/bluechip/answer-rating"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

describe("AnswerRating", () => {
  it("a thumb down: rated down", async () => {
    const rated: Array<string> = []
    const screen = await render(<AnswerRating value={null} onRate={(rating) => rated.push(rating)} />)

    await userEvent.click(screen.getByRole("button", { name: "Not a good answer" }))

    expect(rated).toEqual(["down"])
  })

  it("rated up: the up thumb shows as chosen", async () => {
    const screen = await render(<AnswerRating value="up" onRate={() => undefined} />)

    await expect.element(screen.getByRole("button", { name: "Good answer" })).toHaveAttribute("aria-pressed", "true")
    await expect.element(screen.getByRole("button", { name: "Not a good answer" })).toHaveAttribute(
      "aria-pressed",
      "false"
    )
  })

  it("while sending: neither thumb answers", async () => {
    const screen = await render(<AnswerRating value={null} sending onRate={() => undefined} />)

    await expect.element(screen.getByRole("button", { name: "Good answer" })).toBeDisabled()
  })
})
