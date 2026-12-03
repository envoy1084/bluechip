import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { randomUUID } from "node:crypto"
import { ChannelLinks } from "../../src/modules/channels/ChannelLinks.ts"
import { ALREADY_LINKED, ChatBot } from "../../src/modules/channels/ChatBot.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_channels"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("chat links", (it) => {
  describe("ChatBot.link", () => {
    it.effect("another account's code in a linked chat: refused, the chat stays with its account", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const bot = yield* ChatBot
        const alice = yield* users.make
        const mallory = yield* users.make
        const chat = {
          platform: "telegram",
          threadId: randomUUID(),
          kind: "direct" as const,
          authorId: "42",
          authorName: null
        }
        const first = yield* alice.client.channels.linkCode({ params: { platform: "telegram" } })
        yield* bot.link(chat, first.code)
        const other = yield* mallory.client.channels.linkCode({ params: { platform: "telegram" } })

        const said = yield* bot.link(chat, other.code)
        const aliceLinks = yield* alice.client.channels.links()
        const malloryLinks = yield* mallory.client.channels.links()

        assert.strictEqual(said, ALREADY_LINKED)
        assert.strictEqual(aliceLinks.length, 1)
        assert.deepStrictEqual(malloryLinks, [])
      }))

    it.effect("the refused code, sent again once the chat is unlinked: it links", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const bot = yield* ChatBot
        const links = yield* ChannelLinks
        const alice = yield* users.make
        const bob = yield* users.make
        const chat = {
          platform: "telegram",
          threadId: randomUUID(),
          kind: "direct" as const,
          authorId: "43",
          authorName: null
        }
        const first = yield* alice.client.channels.linkCode({ params: { platform: "telegram" } })
        yield* bot.link(chat, first.code)
        const second = yield* bob.client.channels.linkCode({ params: { platform: "telegram" } })
        yield* bot.link(chat, second.code)

        yield* links.unlinkChat("telegram", chat.threadId)
        yield* bot.link(chat, second.code)
        const bobLinks = yield* bob.client.channels.links()

        assert.strictEqual(bobLinks.length, 1)
      }))
  })
})
