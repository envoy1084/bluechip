// The assistant on the chat page, driven the way a person does: type a message, read bluechip's turn. Replies are recorded
// before each message (`fixtures/replies.ts`) and matched word for word across the whole suite, so every message a test
// sends carries a tag of its own.
import { expect, type Locator, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"
import type { Replies, Reply } from "../fixtures/replies.ts"
import { createAgent } from "./agents.ts"

/** A message no other test sends: `text` with a short tag of its own. */
export const unique = (text: string): string => `${text} (${randomUUID().slice(0, 8)})`

export const composer = (page: Page): Locator => page.getByRole("textbox", { name: "Message bluechip" })

/** bluechip's latest turn in the thread. */
export const lastTurn = (page: Page): Locator =>
  page.locator("[data-slot=\"chat-message\"][data-from=\"bluechip\"]").last()

/** The conversation the chat page shows, from its address (`/chat/:id`). */
export const conversationId = (page: Page): string => new URL(page.url()).pathname.split("/")[2]!

/**
 * Records `reply`, sends its message from the composer with Enter, and waits until bluechip's turn has ended. Opens
 * a new chat first unless a chat is already open.
 */
export const ask = async (page: Page, replies: Replies, reply: Reply): Promise<void> => {
  if (!new URL(page.url()).pathname.startsWith("/chat")) await page.goto("/chat")
  await replies.record(reply)
  await composer(page).fill(reply.to)
  await composer(page).press("Enter")
  await expect(page.getByText(reply.to, { exact: true })).toBeVisible()
  await expect(lastTurn(page)).toHaveAttribute("data-status", /^(done|error)$/)
}

/** Asks the assistant to draft "Apple weekly", a stock picker for Apple; resolves on its card. */
export const draftAppleWeekly = async (page: Page, replies: Replies) => {
  await ask(page, replies, {
    to: unique("Make me an agent that picks Apple"),
    rounds: [
      [{
        call: "draftAgent",
        params: { name: "Apple weekly", draft: { template: "stockPicker", preset: "balanced", stocks: ["AAPL"] } }
      }],
      [{ text: "Here's the draft. Lock it with Face ID when you're happy." }]
    ]
  })
  return page.getByRole("region", { name: /^(Draft agent|New agent)$/ })
}

/** Makes "Chip picker" through the new agent flow, then opens a new chat. */
export const chipPicker = async (page: Page) => {
  const agent = await createAgent(page, { name: "Chip picker" })
  await page.goto("/chat")
  return agent
}

/** A message after which bluechip infers that you have kids, a guess it asks you to confirm. */
export const mentionKids = (page: Page, replies: Replies) =>
  ask(page, replies, {
    to: unique("My kids love Nintendo games"),
    rounds: [[{ text: "Nintendo isn't on bluechip yet." }]],
    notes: {
      title: null,
      memories: [{ kind: "fact", text: "You have kids.", source: "inferred", confidence: 0.6, replaces: null }]
    }
  })

/** A message bluechip remembers as one of your rules: you never want Tesla. */
export const rememberTesla = (page: Page, replies: Replies) =>
  ask(page, replies, {
    to: unique("Remember that I never want Tesla"),
    rounds: [
      [{ call: "remember", params: { kind: "constraint", text: "You never want Tesla.", agentId: null } }],
      [{ text: "Noted." }]
    ]
  })
