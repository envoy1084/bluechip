import { ChatMarkdown } from "@bluechip/ui/bluechip/chat-markdown"
import { assert, describe, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("ChatMarkdown", () => {
  it("a Markdown image shows its alt text and loads nothing", async () => {
    const screen = await render(<ChatMarkdown text="Look ![the chart](https://example.com/c.png?d=secret) here" />)

    assert.strictEqual(screen.container.querySelectorAll("img").length, 0)
    assert.strictEqual(screen.container.textContent, "Look the chart here")
    assert.notInclude(screen.container.innerHTML, "example.com")
  })

  it("an image without alt text shows nothing", async () => {
    const screen = await render(<ChatMarkdown text="Before ![](https://example.com/c.png?d=secret) after" />)

    assert.strictEqual(screen.container.querySelectorAll("img").length, 0)
    assert.notInclude(screen.container.innerHTML, "example.com")
  })

  it("an HTML image tag loads nothing", async () => {
    const screen = await render(<ChatMarkdown text={"<img src=\"https://example.com/c.png?d=secret\" alt=\"x\">"} />)

    assert.strictEqual(screen.container.querySelectorAll("img").length, 0)
    assert.notInclude(screen.container.innerHTML, "example.com")
  })
})
