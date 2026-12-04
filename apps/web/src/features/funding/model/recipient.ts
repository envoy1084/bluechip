// What's typed in the withdrawal's To field: nothing yet, an address, a name to look up (a bare handle is under
// bchip.eth), or neither; and, once a name is looked up, what the field shows and whether it can be sent to.
import { Address } from "@bluechip/domain/Ids"
import { fullNameOf, type Recipient } from "@bluechip/domain/names/Recipient"
import type { RecipientStatus } from "@bluechip/ui/bluechip/recipient-field"
import * as Schema from "effect/Schema"
import { normalize } from "viem/ens"

export type RecipientInput =
  | { readonly _tag: "empty" }
  | { readonly _tag: "address"; readonly address: Address }
  | { readonly _tag: "name"; readonly name: string }
  | { readonly _tag: "invalid"; readonly problem: string }

/** What `typed` is: an address, a name as ENSIP-15 normalises it, or neither, with why. */
export const recipientInput = (typed: string): RecipientInput => {
  const text = typed.trim()
  if (text === "") return { _tag: "empty" }
  if (Schema.is(Address)(text)) return { _tag: "address", address: text }
  if (/^0x/i.test(text)) return { _tag: "invalid", problem: "That isn't a Base address: 0x and 40 letters or digits." }

  try {
    const name = normalize(fullNameOf(text))
    if (name.split(".").some((label) => label === "")) throw new Error("an empty label")
    return { _tag: "name", name }
  } catch {
    return { _tag: "invalid", problem: "That isn't an address or a name. Try 0x… or a name like bob.bchip.eth." }
  }
}

/** What the server last said about a name: still asking, where it sends, no address, or that it couldn't look. */
export interface NameLookup {
  readonly name: string
  readonly answer: "waiting" | "notFound" | "unavailable" | Recipient
}

/** The field's status, the name and address it shows, and whether the withdrawal can go to it. */
export interface RecipientView {
  readonly status: RecipientStatus
  readonly name?: string
  readonly address?: string
  /** Sendable as it stands; an Ethereum-only name once you've said you're sure. */
  readonly sendable: boolean
}

/** The field from what's typed and the latest lookup; `acknowledged` is the Ethereum-only checkbox. */
export const recipientView = (input: RecipientInput, lookup: NameLookup, acknowledged: boolean): RecipientView => {
  switch (input._tag) {
    case "empty":
      return { status: "empty", sendable: false }
    case "invalid":
      return { status: "invalid", sendable: false }
    case "address":
      return { status: "address", address: input.address, sendable: true }
    case "name": {
      const { name } = input
      const answer = lookup.name === name ? lookup.answer : "waiting"
      if (answer === "waiting") return { status: "resolving", name, sendable: false }
      if (answer === "notFound") return { status: "noAddress", name, sendable: false }
      if (answer === "unavailable") return { status: "unavailable", name, sendable: false }

      const shown = { name: answer.name, address: answer.address }
      if (answer.bluechip) return { status: "bluechip", ...shown, sendable: true }
      if (answer.source === "ethereumOnly") return { status: "ethereumOnly", ...shown, sendable: acknowledged }
      return { status: answer.source, ...shown, sendable: true }
    }
  }
}
