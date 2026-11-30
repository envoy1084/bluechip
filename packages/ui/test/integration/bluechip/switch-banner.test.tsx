import { SwitchBanner } from "@bluechip/ui/bluechip/switch-banner"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("SwitchBanner", () => {
  it.each(
    [
      {
        part: "trading",
        expected:
          "Trading is pausedbluechip has paused every trade for now. Your money stays where it is, and you can still pause agents."
      },
      {
        part: "sponsorship",
        expected:
          "Sponsored gas is pausedTrades pay their gas from your cash if your gas setting allows it, and wait if it doesn't."
      },
      {
        part: "automations",
        expected:
          "Automations are pausedNone of them run until bluechip turns them back on. Your agents keep their limits."
      },
      { part: "assistant", expected: "The assistant is off for nowEverything else works as usual." },
      {
        part: "telegram",
        expected:
          "Telegram is off for nowThe bot won't answer or send messages until it's back. The app works as usual."
      },
      {
        part: "bundler",
        expected:
          "Trades are slow to go outThe network that sends trades to Base isn't answering. Only safety actions go out; trades wait and go once it's back."
      }
    ] as const
  )("$part: says what's off and what still works", async ({ expected, part }) => {
    const screen = await render(<SwitchBanner part={part} />)

    await expect.element(screen.getByRole("status")).toHaveTextContent(expected)
  })

  it("stocks: names each stock", async () => {
    const screen = await render(<SwitchBanner part="stocks" stocks={["Nvidia", "Tesla", "Apple"]} />)

    await expect.element(screen.getByText("Trading in Nvidia, Tesla and Apple is paused")).toBeVisible()
  })

  it("a reason goes first", async () => {
    const screen = await render(
      <SwitchBanner part="stocks" stocks={["Nvidia"]} reason="Nvidia's price feed is late." />
    )

    await expect.element(screen.getByRole("status")).toHaveTextContent(
      "Trading in Nvidia is pausedNvidia's price feed is late. Those trades wait until it's back. Everything else trades as usual."
    )
  })
})
