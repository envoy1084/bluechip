import {
  ChatConversation,
  ChatConversationContent,
  useChatScrollElement
} from "@bluechip/ui/bluechip/chat-conversation"
import { assert, describe, it } from "@effect/vitest"
import { useLayoutEffect } from "react"
import { render } from "vitest-browser-react"

describe("useChatScrollElement", () => {
  it("is null in the content's first layout effect, before the log has mounted", async () => {
    const seen: Array<HTMLElement | null | undefined> = []
    function Probe() {
      const scrollElement = useChatScrollElement()
      useLayoutEffect(() => {
        seen.push(scrollElement())
      }, [scrollElement])
      return null
    }

    await render(
      <ChatConversation>
        <ChatConversationContent>
          <Probe />
        </ChatConversationContent>
      </ChatConversation>
    )

    assert.deepStrictEqual(seen, [null])
  })

  it("is the log's scrolling element once it has mounted", async () => {
    let scrollElement: () => HTMLElement | null = () => null
    function Probe() {
      scrollElement = useChatScrollElement()
      return null
    }

    const screen = await render(
      <ChatConversation label="Your chat">
        <ChatConversationContent>
          <Probe />
        </ChatConversationContent>
      </ChatConversation>
    )

    const element = scrollElement()
    assert.notStrictEqual(element, null)
    assert.strictEqual(screen.getByRole("log").element().contains(element), true)
  })
})
