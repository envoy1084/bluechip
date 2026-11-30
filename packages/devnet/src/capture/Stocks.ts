/**
 * The stock tokens and their feeds on the bare chain. Each stock is a real B20 at its real address: a token created
 * on the bare chain (Coinbase's salt can't be replayed), with the admin as minter and operator and the fork's
 * multiplier, then copied over, since a B20 keeps its state in its own storage. Every feed bluechip reads becomes the
 * devnet's `MockFeed`, starting at the fork's price.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import * as Effect from "effect/Effect"
import {
  type Address,
  decodeAbiParameters,
  decodeFunctionResult,
  encodeAbiParameters,
  encodeFunctionData,
  type Hex,
  keccak256,
  pad,
  parseAbi,
  toHex
} from "viem"
import { ADMIN } from "../Accounts.ts"
import type { Anvil } from "../Anvil.ts"
import { feedsOf, setFeed } from "../Feeds.ts"
import { dumpedStorage } from "./Prestate.ts"

const B20_FACTORY: Address = "0xB20f000000000000000000000000000000000000"
const ACTIVATION_REGISTRY: Address = "0x8453000000000000000000000000000000000001"
const MINT_ROLE = keccak256(toHex("MINT_ROLE"))
const OPERATOR_ROLE = keccak256(toHex("OPERATOR_ROLE"))

const abi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function multiplier() view returns (uint256)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
  "function createB20(uint8 variant, bytes32 salt, bytes params, bytes[] initCalls) returns (address)",
  "function activate(bytes32 feature)",
  "function grantRole(bytes32 role, address account)",
  "function updateMultiplier(uint256 multiplier)"
])

const B20_PARAMS = [{
  type: "tuple",
  components: [{ type: "uint8" }, { type: "string" }, { type: "string" }, { type: "address" }, { type: "uint8" }]
}] as const

const read = <A>(node: Anvil["Service"], to: Address, functionName: "name" | "symbol" | "decimals" | "multiplier") =>
  node.call({ to, data: encodeFunctionData({ abi, functionName }) }).pipe(
    Effect.map((data) => decodeFunctionResult({ abi, functionName, data }) as A)
  )

// B20 creation is gated by the ActivationRegistry: the factory names the feature it needs, the admin activates it.
const activateB20 = Effect.fnUntraced(function*(bare: Anvil["Service"]) {
  const params = encodeAbiParameters(B20_PARAMS, [[1, "probe", "PROBE", ADMIN, 8]])
  const data = encodeFunctionData({ abi, functionName: "createB20", args: [0, pad("0x01"), params, []] })
  const revert = yield* bare.call({ to: B20_FACTORY, data }).pipe(
    Effect.as(""),
    Effect.catch((error) => Effect.succeed(String(error.cause)))
  )
  const feature = /0xb9b2a425:?\s*(?:0x)?([0-9a-f]{64})/.exec(revert)?.[1]
  if (feature === undefined) return

  yield* bare.send("activating B20", {
    to: ACTIVATION_REGISTRY,
    data: encodeFunctionData({ abi, functionName: "activate", args: [`0x${feature}`] })
  })
})

/**
 * Creates `deployment`'s stocks on `bare` at their addresses on `fork`, with the fork's names, decimals and
 * multipliers.
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const installStocks = Effect.fnUntraced(
  function*(fork: Anvil["Service"], bare: Anvil["Service"], deployment: Deployment) {
    yield* activateB20(bare)

    for (const stock of deployment.stocks) {
      const name = yield* read<string>(fork, stock.token, "name")
      const symbol = yield* read<string>(fork, stock.token, "symbol")
      const decimals = yield* read<number>(fork, stock.token, "decimals")
      const multiplier = yield* read<bigint>(fork, stock.token, "multiplier")

      const params = encodeAbiParameters(B20_PARAMS, [[1, name, symbol, ADMIN, decimals]])
      const create = encodeFunctionData({
        abi,
        functionName: "createB20",
        args: [0, keccak256(toHex(`bluechip devnet ${stock.symbol}`)), params, []]
      })
      const [template] = decodeAbiParameters([{ type: "address" }], yield* bare.call({ to: B20_FACTORY, data: create }))
      yield* bare.send(`creating ${stock.symbol}`, { to: B20_FACTORY, data: create })

      for (const role of [MINT_ROLE, OPERATOR_ROLE]) {
        yield* bare.send(`granting ${stock.symbol} a role`, {
          to: template,
          data: encodeFunctionData({ abi, functionName: "grantRole", args: [role, ADMIN] })
        })
      }
      if (multiplier !== BigInt(10) ** BigInt(18)) {
        yield* bare.send(`setting ${stock.symbol}'s multiplier`, {
          to: template,
          data: encodeFunctionData({ abi, functionName: "updateMultiplier", args: [multiplier] })
        })
      }

      yield* bare.setCode(stock.token, "0xef")
      for (const [slot, value] of Object.entries(yield* dumpedStorage(bare, template))) {
        yield* bare.setStorage(stock.token, slot as Hex, value)
      }
    }
  }
)

/**
 * Puts `mockFeed`'s code at every feed `deployment` lists, starting at the fork's answer.
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const installFeeds = Effect.fnUntraced(
  function*(fork: Anvil["Service"], bare: Anvil["Service"], deployment: Deployment, mockFeed: Hex) {
    for (const feed of feedsOf(deployment)) {
      const data = yield* fork.call({ to: feed, data: encodeFunctionData({ abi, functionName: "latestRoundData" }) })
      const [, answer] = decodeFunctionResult({ abi, functionName: "latestRoundData", data })
      yield* bare.setCode(feed, mockFeed)
      yield* setFeed(bare, feed, answer, 0)
    }
  }
)
