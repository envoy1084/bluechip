// The portfolio's value history as the server keeps it: a snapshot every 4 hours.
import * as DateTime from "effect/DateTime"

/**
 * `count` snapshots 4 hours apart, the last at 30 Nov 2026 20:00 UTC, worth $100, $101, … in USDC units, $100 of it
 * deposited.
 */
export const snapshots = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    at: DateTime.makeUnsafe(Date.UTC(2026, 10, 30, 20) - (count - 1 - index) * 4 * 60 * 60 * 1000),
    value: BigInt((100 + index) * 1_000_000),
    deposited: BigInt(100_000_000)
  }))
