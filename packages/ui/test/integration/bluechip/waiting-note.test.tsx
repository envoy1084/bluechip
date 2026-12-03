import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("WaitingNote", () => {
  it.each(
    [
      {
        reason: "cash",
        expected:
          "Waiting for cashThe cash it needs is reserved for another trade that's on its way. It tries again at 2:15 PM."
      },
      {
        reason: "shares",
        expected:
          "Waiting for sharesThe shares it sells are reserved for another trade that's on its way. It tries again at 2:15 PM."
      },
      { reason: "chain", expected: "Waiting for BaseBase isn't answering right now. It tries again at 2:15 PM." },
      {
        reason: "limit",
        expected: "Waiting for a limit to resetIts limit is used up for now. It tries again at 2:15 PM."
      },
      {
        reason: "sponsoredGas",
        expected:
          "Waiting for sponsored gasThis month's sponsored gas is spent, and your gas setting doesn't pay from your cash. It tries again at 2:15 PM."
      },
      {
        reason: "prices",
        expected: "Waiting for pricesMarkets are closed, or prices are out of date. It tries again at 2:15 PM."
      },
      {
        reason: "gas",
        expected:
          "Waiting for gasGas costs more right now than this agent's gas budget allows. It tries again at 2:15 PM."
      },
      {
        reason: "dayEnding",
        expected:
          "Waiting for the new dayTrades don't go out in the last minute of the UTC day. It tries again at 2:15 PM."
      }
    ] as const
  )("$reason: says why and when it tries again", async ({ expected, reason }) => {
    const screen = await render(<WaitingNote reason={reason} retryAt="2:15 PM" />)

    await expect.element(screen.getByRole("status")).toHaveTextContent(expected)
  })

  it("approval: asks for your OK, with no time", async () => {
    const screen = await render(<WaitingNote reason="approval" retryAt="2:15 PM" />)

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "Waiting for your OKIt's bigger than this agent's largest trade, so it needs your Face ID."
    )
  })

  it("a detail of its own replaces the reason's line", async () => {
    const screen = await render(<WaitingNote reason="cash" detail="Your $50 buy of Tesla goes first." />)

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "Waiting for cashYour $50 buy of Tesla goes first."
    )
  })
})
