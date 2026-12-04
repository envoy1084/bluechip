// An account on a fork of Base: Kernel, Namera's WebAuthn validator and the EntryPoint as Base runs them, and ENS's
// reverse registrar, where it sets its primary name.
import { addOwnerCall, credentialIdOf, ownersOf, removeOwnerCall } from "@bluechip/chain/account/Owners"
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { registerCall, registeredIn } from "@bluechip/chain/ens/Erc8004"
import { primaryNameCall } from "@bluechip/chain/ens/PrimaryName"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { softwarePasskey } from "@bluechip/devnet/Passkeys"
import { TestAccounts } from "@bluechip/devnet/TestAccounts"
import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { encodeFunctionData, erc20Abi, getAddress, parseAbi } from "viem"
import { entryPoint07Address } from "viem/account-abstraction"

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

layer(DevnetTest.layerFork, { timeout: "120 seconds" })("an account on Base", (it) => {
  it.effect("its first operation deploys it through the EntryPoint, owned by its passkey", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make()
      const before = yield* chain.use("code", (client) => client.getCode({ address: account.account }))

      const receipt = yield* account.send([{
        to: USDC,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [account.account, 0n] })
      }])

      const after = yield* chain.use("code", (client) => client.getCode({ address: account.account }))
      assert.deepStrictEqual(
        {
          before,
          deployed: after !== undefined && after !== "0x",
          entryPoint: getAddress(receipt.entryPoint),
          owners: yield* ownersOf(account.account)
        },
        {
          before: undefined,
          deployed: true,
          entryPoint: entryPoint07Address,
          owners: { threshold: 1, credentialIds: [credentialIdOf(account.owner.publicKey)] }
        }
      )
    }))

  it.effect("a second passkey added, which then removes the first", () =>
    Effect.gen(function*() {
      const accounts = yield* TestAccounts
      const first = yield* accounts.make()
      const second = softwarePasskey()
      yield* first.send([addOwnerCall(second.publicKey)])
      const both = yield* ownersOf(first.account)

      yield* (yield* accounts.of(second, first.account)).send([removeOwnerCall(first.owner.publicKey)])

      assert.deepStrictEqual(
        { both: [...both.credentialIds].sort(), after: yield* ownersOf(first.account) },
        {
          both: [credentialIdOf(first.owner.publicKey), credentialIdOf(second.publicKey)].sort(),
          after: { threshold: 1, credentialIds: [credentialIdOf(second.publicKey)] }
        }
      )
    }))

  it.effect("its primary name set on ENS's reverse registrar, which then names it", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const registrar = (yield* ChainDeployment).reverseRegistrar!
      const account = yield* (yield* TestAccounts).make()

      yield* account.send([primaryNameCall(registrar, "alice.bchip.eth")])
      const name = yield* chain.use("reverse name", (client) =>
        client.readContract({
          address: registrar,
          abi: parseAbi(["function nameForAddr(address) view returns (string)"]),
          functionName: "nameForAddr",
          args: [account.account]
        }))

      assert.strictEqual(name, "alice.bchip.eth")
    }))

  it.effect("listed on ERC-8004 from the account: it owns the agent's token, at the registration file's address", () =>
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const registry = (yield* ChainDeployment).erc8004!.identityRegistry
      const account = yield* (yield* TestAccounts).make()
      const uri = `https://api.bluechip.markets/api/public/erc8004/${account.account.toLowerCase()}-0`

      const receipt = yield* account.send([registerCall(registry, uri)])
      const id = registeredIn(receipt.logs, registry, account.account, uri)!
      const token = yield* chain.use("agent token", async (client) => {
        const abi = parseAbi([
          "function ownerOf(uint256) view returns (address)",
          "function tokenURI(uint256) view returns (string)"
        ])
        return {
          owner: await client.readContract({ address: registry, abi, functionName: "ownerOf", args: [id] }),
          uri: await client.readContract({ address: registry, abi, functionName: "tokenURI", args: [id] })
        }
      })

      assert.deepStrictEqual({ owner: getAddress(token.owner), uri: token.uri }, {
        owner: getAddress(account.account),
        uri
      })
    }))
})
