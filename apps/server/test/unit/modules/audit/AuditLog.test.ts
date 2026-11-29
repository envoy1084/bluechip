import { assert, describe, it } from "@effect/vitest"
import { userAgentFamily } from "../../../../src/modules/audit/AuditLog.ts"

describe("userAgentFamily", () => {
  it.each([
    {
      name: "Chrome",
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36",
      expected: "Chrome"
    },
    {
      name: "Safari",
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      expected: "Safari"
    },
    {
      name: "Edge, which also says Chrome",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 Edg/141.0",
      expected: "Edge"
    },
    {
      name: "Firefox",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      expected: "Firefox"
    },
    { name: "Telegram's in-app browser", userAgent: "Mozilla/5.0 ... Telegram-Android/11.0", expected: "Telegram" },
    { name: "something else", userAgent: "curl/8.7.1", expected: "other" },
    { name: "none", userAgent: "", expected: "unknown" }
  ])("$name", ({ expected, userAgent }) => {
    assert.strictEqual(userAgentFamily(userAgent), expected)
  })
})
