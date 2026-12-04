// "Names: send to one, copy an agent": what chat does with names, in order. A withdrawal to a bluechip name, to a name
// listing one address for every network, to one listing only an Ethereum address (which asks you to be sure), and to a
// plain address; a name with no address; a public agent copied by its name, and one that can't be.
import type { Card } from "@bluechip/domain/assistant/Card"
import type { Address, CardId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { Recipient, type RecipientSource } from "@bluechip/domain/names/Recipient"
import { draftAgentCard } from "../../cards/agentCards.ts"
import { draftedAgent } from "../../castRecords.ts"
import { fails, say, shows, type ThreadContext, type Turn } from "../../rounds.ts"

// Made-up addresses, the same each time.
const BOB = "0x3f5ce5fbfe3e9af3971dd833d26ba9b5c936f0be" as Address
const NICK = "0x71c7656ec7ab88b098defb751b7401b5f6d8976f" as Address
const OLD_WALLET = "0x5aeda56215b167893e80b4fe645ba6d5bab767de" as Address
const PLAIN = "0x8ba1f109551bd432803012645ac136ddd64dba72" as Address

export const namesInChat = ({ mint }: ThreadContext): ReadonlyArray<Turn> => {
  const withdrawal = (
    you: string,
    dollars: number,
    to: {
      readonly name: string
      readonly address: Address
      readonly source: RecipientSource
      readonly bluechip: boolean
    },
    after: string
  ): Turn => {
    const card: Card = {
      _tag: "Withdrawal",
      id: mint.id("card") as CardId,
      recipient: new Recipient(to),
      amount: Usdc.make(BigInt(dollars * 1e6))
    }
    return {
      you,
      rounds: [[shows(mint, "proposeWithdrawal", { dollars, to: to.name }, card)], [say(after)]]
    }
  }

  const copied = draftedAgent(mint, {
    name: "Momentum (copy)",
    template: "stockPicker",
    preset: "balanced",
    stocks: ["NVDA", "MSFT"],
    targets: []
  })
  // Copying starts no automations: the card has none to keep.
  const drafted = draftAgentCard(mint, copied)
  const copyCard: Card = drafted._tag === "DraftAgent" ? { ...drafted, automations: [] } : drafted

  return [
    withdrawal(
      "Send $20 to bob",
      20,
      { name: "bob.bchip.eth", address: BOB, source: "base", bluechip: true },
      "bob.bchip.eth is a bluechip account. Review it, then send with Face ID."
    ),
    withdrawal(
      "Send $50 to nick.eth",
      50,
      { name: "nick.eth", address: NICK, source: "anyChain", bluechip: false },
      "nick.eth lists one address for every network, so it receives on Base."
    ),
    withdrawal(
      "Send $15 to oldwallet.eth",
      15,
      { name: "oldwallet.eth", address: OLD_WALLET, source: "ethereumOnly", bluechip: false },
      "That name only lists an Ethereum address. Send only if you know it receives on Base: the review asks you to tick that."
    ),
    withdrawal(
      `Send $10 to ${PLAIN}`,
      10,
      { name: PLAIN, address: PLAIN, source: "base", bluechip: false },
      "Ready to review. Check the address before you send: sends can't be undone."
    ),
    {
      you: "Send $5 to nobody",
      rounds: [[
        fails(
          mint,
          "proposeWithdrawal",
          { dollars: 5, to: "nobody" },
          "nobody isn't a name with an address to send to."
        )
      ], [
        say("nobody.bchip.eth doesn't point to an account. Check the name, or send to an address.")
      ]]
    },
    {
      you: "Copy momentum.alex",
      rounds: [[shows(mint, "copyAgent", { name: "momentum.alex" }, copyCard)], [
        say(
          "Copied **Momentum** from momentum.alex.bchip.eth: its rules check out on Base, so yours gets the same limits. Lock it with Face ID to start it."
        )
      ]]
    },
    {
      you: "Copy whale.sam",
      rounds: [[
        fails(
          mint,
          "copyAgent",
          { name: "whale.sam" },
          "whale.sam isn't a public bluechip agent whose rules check out on chain."
        )
      ], [say("whale.sam.bchip.eth isn't public, or its rules don't match what Base holds, so it can't be copied.")]]
    }
  ]
}
