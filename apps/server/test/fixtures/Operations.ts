// Operations for tests of the sender's bookkeeping: not real user operations, each with a hash of its own (32 bytes,
// which the bundler can be asked about) and a send that counts itself.
import type { UserId } from "@bluechip/domain/Ids"
import * as Ref from "effect/Ref"
import { type Hex, keccak256, toHex } from "viem"
import type { Outgoing } from "../../src/modules/sending/Sender.ts"

/** The `n`th operation of `userId`'s account, a trade of yours paid sponsored; `sends` counts each time it goes out. */
export const outgoing = (
  options: { readonly userId: UserId; readonly account: Hex; readonly n: number },
  sends: Ref.Ref<number>
): Outgoing => ({
  userId: options.userId,
  account: options.account,
  lane: options.n,
  nonce: BigInt(options.n),
  hash: keccak256(toHex(`${options.userId}:${options.n}`)),
  kind: "trade",
  priority: "yours",
  payer: "sponsored",
  maxUsd: 0.1,
  send: Ref.update(sends, (count) => count + 1)
})
