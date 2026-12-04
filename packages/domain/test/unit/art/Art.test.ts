import { agentArtSeed, avatarSvg, headerSvg, isArtSeed } from "@bluechip/domain/art/Art"
import { assert, describe, it } from "@effect/vitest"

const ACCOUNT = "0x00000000000000000000000000000000000000aa"

describe("art", () => {
  it("the same seed: the same avatar and header", () => {
    assert.deepStrictEqual([avatarSvg(ACCOUNT), headerSvg(ACCOUNT)], [avatarSvg(ACCOUNT), headerSvg(ACCOUNT)])
  })

  it("another seed: another header", () => {
    assert.notStrictEqual(headerSvg(ACCOUNT), headerSvg(agentArtSeed(ACCOUNT, 2)))
  })

  it("an avatar is 512 square, a header 1500 by 500", () => {
    assert.deepStrictEqual(
      [
        avatarSvg(ACCOUNT).includes("width=\"512\" height=\"512\""),
        headerSvg(ACCOUNT).includes("width=\"1500\" height=\"500\"")
      ],
      [true, true]
    )
  })
})

describe("isArtSeed", () => {
  it.each(
    [
      { name: "an account's address", seed: ACCOUNT, expected: true },
      { name: "an agent's address and lane", seed: `${ACCOUNT}-12`, expected: true },
      { name: "a name", seed: "alice.bchip.eth", expected: false },
      { name: "capitals: not as served", seed: ACCOUNT.toUpperCase().replace("0X", "0x"), expected: false },
      { name: "a path", seed: `${ACCOUNT}/../x`, expected: false }
    ] as const
  )("$name", ({ expected, seed }) => {
    assert.strictEqual(isArtSeed(seed), expected)
  })
})
