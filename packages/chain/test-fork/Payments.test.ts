// Money out on a fork of Base, and what its gas cost: a withdrawal of USDC to an address with gas from the account's
// ETH, and a plan's payment to the treasury Safe with gas in USDC through Circle's paymaster, each cost read as the
// server books it (`operationCost`, `circleUsdcOf`) and compared with what left the account. Circle's charge isn't in
// the bundler's logs of the operation (pinned, with the right behaviour skipped as a bug).
import { ChainClient } from "@bluechip/chain/ChainClient"
import { baseDeployment, TREASURY_SAFE } from "@bluechip/chain/deployments/Base"
import { circleUsdcOf } from "@bluechip/chain/gas/Paymasters"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { TestAccounts } from "@bluechip/devnet/TestAccounts"
import { balanceOf } from "@bluechip/devnet/Tokens"
import { operationCost } from "@bluechip/domain/gas/Costs"
import { PRICES } from "@bluechip/domain/plans/Prices"
import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { encodeFunctionData, erc20Abi, getAddress } from "viem"
import { entryPoint07Abi, entryPoint07Address } from "viem/account-abstraction"

const PAYEE = "0x000000000000000000000000000000000000dEaD"

layer(DevnetTest.layerFork, { timeout: "180 seconds" })("money out on Base", (it) => {
  it.effect("a withdrawal of 250 dollars, gas from the account's ETH: the cost booked is the ETH it paid", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 1_000_000_000n } })
      // What the account holds in ETH: its balance and its deposit at the EntryPoint, where its prefund's change stays.
      const held = chain.use("eth", (client) =>
        Promise.all([
          client.getBalance({ address: account.account }),
          client.readContract({
            address: entryPoint07Address,
            abi: entryPoint07Abi,
            functionName: "balanceOf",
            args: [account.account]
          })
        ]).then(([balance, deposit]) => balance + deposit))
      const eth = yield* held
      const payee = yield* balanceOf(devnet.anvil, baseDeployment, PAYEE, "USDC")

      const receipt = yield* account.send([{
        to: baseDeployment.usdc,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [PAYEE, 250_000_000n] })
      }])

      const cost = operationCost({
        decided: "account",
        sponsorship: "none",
        circleUsdc: null,
        included: {
          actualGasUsed: receipt.actualGasUsed,
          actualGasCost: receipt.actualGasCost,
          effectiveGasPrice: receipt.receipt.effectiveGasPrice,
          l1Fee: 0n,
          operationBytes: 0,
          bundleBytes: 0,
          bundleGasUsed: receipt.receipt.gasUsed,
          bundleOperationsGasUsed: receipt.actualGasUsed
        }
      })
      assert.deepStrictEqual(
        {
          usdc: yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"),
          paid: (yield* balanceOf(devnet.anvil, baseDeployment, PAYEE, "USDC")) - payee,
          cost: { ...cost, positive: cost.wei > 0n },
          eth: eth - (yield* held)
        },
        {
          usdc: 750_000_000n,
          paid: 250_000_000n,
          cost: { payer: "account", wei: cost.wei, usdc: null, positive: true },
          eth: cost.wei
        }
      )
    }))

  it.effect("Plus for a month paid to the treasury, gas in USDC through Circle's paymaster: what it took", () =>
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const chain = yield* ChainClient
      const account = yield* (yield* TestAccounts).make({ funds: { USDC: 100_000_000n } })
      // Circle's paymaster takes a permit the account signs, which it checks against the deployed account.
      yield* account.send([{
        to: baseDeployment.usdc,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PAYEE, 0n] })
      }])
      const eth = yield* chain.use("eth", (client) => client.getBalance({ address: account.account }))
      const treasury = yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")

      const receipt = yield* account.send([{
        to: baseDeployment.usdc,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [TREASURY_SAFE, PRICES.plus.month] })
      }], { gas: "circle" })

      const parties = {
        usdc: baseDeployment.usdc,
        paymaster: baseDeployment.gas.circlePaymaster!,
        account: account.account
      }
      // The bundle holds this operation alone, so its transaction's logs are the operation's, validation's included.
      const taken = circleUsdcOf(receipt.receipt.logs, parties)
      assert.deepStrictEqual(
        {
          paymaster: getAddress(receipt.paymaster!),
          paid: (yield* balanceOf(devnet.anvil, baseDeployment, TREASURY_SAFE, "USDC")) - treasury,
          gas: 100_000_000n - PRICES.plus.month -
            (yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC")),
          positive: (taken ?? 0n) > 0n,
          eth: yield* chain.use("eth", (client) => client.getBalance({ address: account.account })),
          // What GasPolicy reads today: the operation's own logs from the bundler, which hold only Circle's refund.
          booked: circleUsdcOf(receipt.logs, parties)
        },
        {
          paymaster: baseDeployment.gas.circlePaymaster!,
          paid: 9_000_000n,
          gas: taken,
          positive: true,
          eth,
          booked: null
        }
      )
    }))

  it.effect.skip(
    "Circle's charge read from the operation's own logs (bug: Circle's paymaster takes its USDC in validation, " +
      "before BeforeExecution, so the bundler's receipt logs hold only its refund and GasPolicy books usdc: null)",
    () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const account = yield* (yield* TestAccounts).make({ funds: { USDC: 100_000_000n } })
        yield* account.send([{
          to: baseDeployment.usdc,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PAYEE, 0n] })
        }])

        const receipt = yield* account.send([{
          to: baseDeployment.usdc,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [PAYEE, 1_000_000n] })
        }], { gas: "circle" })

        const cost = operationCost({
          decided: "usdc",
          sponsorship: "none",
          circleUsdc: circleUsdcOf(receipt.logs, {
            usdc: baseDeployment.usdc,
            paymaster: baseDeployment.gas.circlePaymaster!,
            account: account.account
          }),
          included: {
            actualGasUsed: receipt.actualGasUsed,
            actualGasCost: receipt.actualGasCost,
            effectiveGasPrice: receipt.receipt.effectiveGasPrice,
            l1Fee: 0n,
            operationBytes: 0,
            bundleBytes: 0,
            bundleGasUsed: receipt.receipt.gasUsed,
            bundleOperationsGasUsed: receipt.actualGasUsed
          }
        })

        assert.strictEqual(
          cost.usdc,
          99_000_000n - (yield* balanceOf(devnet.anvil, baseDeployment, account.account, "USDC"))
        )
      })
  )
})
