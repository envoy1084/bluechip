import { notificationOfOutsideRecovery } from "@bluechip/domain/notifications/SecurityDrafts"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("notificationOfOutsideRecovery", () => {
  it("a request that landed on Friday 27 November, at 10:00 UTC", () => {
    const draft = notificationOfOutsideRecovery({
      txHash: "0xabc",
      at: DateTime.makeUnsafe("2026-11-27T10:00:00Z")
    })

    assert.deepStrictEqual(draft, {
      link: "/settings/security",
      subjectType: "recovery",
      subjectId: "0xabc",
      kind: "recoveryRequested",
      title: "Someone asked to recover your account outside bluechip",
      body: "Your recovery key asked onchain to change your passkeys, without going through bluechip. It can happen " +
        "from Sun 29 Nov, 10:00 UTC. If this wasn't you, cancel it now and remove your recovery key.",
      dedupeKey: "recoveryOutside:0xabc"
    })
  })
})
