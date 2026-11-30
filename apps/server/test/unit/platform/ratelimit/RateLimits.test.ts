import { assert, describe, it } from "@effect/vitest"
import { classOf } from "../../../../src/platform/ratelimit/RateLimits.ts"

describe("classOf", () => {
  it.each(
    [
      { method: "POST", path: "/api/auth/login/options", expected: "auth" },
      { method: "POST", path: "/api/recovery/sign-in", expected: "auth" },
      { method: "POST", path: "/api/admin/auth/verify", expected: "auth" },
      { method: "GET", path: "/api/portfolio", expected: "read" },
      { method: "HEAD", path: "/api/agents", expected: "read" },
      { method: "GET", path: "/api/events", expected: "events" },
      { method: "POST", path: "/api/trades", expected: "trade" },
      { method: "POST", path: "/api/trades/trade_01/confirm", expected: "trade" },
      { method: "POST", path: "/api/withdrawals", expected: "trade" },
      { method: "POST", path: "/api/intents", expected: "trade" },
      { method: "POST", path: "/api/intents/intent_01/approve", expected: "trade" },
      { method: "POST", path: "/api/intents/requests/request_01/confirm", expected: "trade" },
      { method: "POST", path: "/api/intents/intent_01/cancel", expected: "write" },
      { method: "POST", path: "/api/assistant/conversations", expected: "assistant" },
      { method: "DELETE", path: "/api/assistant/conversations/conversation_01", expected: "write" },
      { method: "POST", path: "/api/agents", expected: "write" },
      { method: "POST", path: "/api/rpc", expected: undefined },
      { method: "POST", path: "/api/sync/t", expected: undefined },
      { method: "POST", path: "/api/telegram/webhook", expected: undefined },
      { method: "GET", path: "/health/ready", expected: undefined }
    ] as const
  )("$method $path", ({ expected, method, path }) => {
    assert.strictEqual(classOf(method, path), expected)
  })
})
