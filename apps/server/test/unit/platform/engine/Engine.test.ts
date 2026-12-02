import { assert, describe, it } from "@effect/vitest"
import { ownAddress } from "../../../../src/platform/engine/Engine.ts"

const loopback = {
  address: "127.0.0.1",
  netmask: "255.0.0.0",
  family: "IPv4",
  mac: "00:00:00:00:00:00",
  internal: true,
  cidr: "127.0.0.1/8"
} as const
const ipv6 = {
  address: "fe80::1",
  netmask: "ffff:ffff:ffff:ffff::",
  family: "IPv6",
  mac: "02:42:ac:11:00:02",
  internal: false,
  cidr: "fe80::1/64",
  scopeid: 0
} as const
const internal = {
  address: "10.0.1.5",
  netmask: "255.255.255.0",
  family: "IPv4",
  mac: "02:42:0a:00:01:05",
  internal: false,
  cidr: "10.0.1.5/24"
} as const

describe("ownAddress", () => {
  it.each(
    [
      {
        name: "a container on one network",
        interfaces: { lo: [loopback], eth0: [ipv6, internal] },
        expected: "10.0.1.5"
      },
      { name: "only the loopback", interfaces: { lo: [loopback] }, expected: "localhost" },
      { name: "no interfaces", interfaces: {}, expected: "localhost" }
    ] as const
  )("$name", ({ expected, interfaces }) => {
    assert.strictEqual(ownAddress(interfaces), expected)
  })
})
