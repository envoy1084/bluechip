/**
 * Gas on the bare chain as on Base: Base's `GasPriceOracle` (the L1 fee an operation's data costs), copied with what
 * it reads, and Circle's USDC paymaster, copied from a real operation it pays for on the fork, then deposited and
 * staked on the bare chain's EntryPoint (whose storage the capture doesn't copy), as ERC-7562 needs for a paymaster
 * with a post-operation.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import * as KernelAccount from "@namera-ai/sdk/accounts/KernelAccount"
import * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import * as Effect from "effect/Effect"
import { createPublicClient, encodeFunctionData, http, keccak256, parseAbi, toHex, zeroAddress } from "viem"
import { entryPoint07Abi, toPackedUserOperation, type UserOperation } from "viem/account-abstraction"
import { privateKeyToAccount } from "viem/accounts"
import { base } from "viem/chains"
import { ADMIN } from "../Accounts.ts"
import type { Anvil } from "../Anvil.ts"
import { BASE_FEES } from "../Fees.ts"
import { balanceSlot } from "../Tokens.ts"
import { copyAccounts, prestateOf, type Sample } from "./Prestate.ts"

const gasPriceOracleAbi = parseAbi(["function getL1Fee(bytes data) view returns (uint256)"])
const stakeAbi = parseAbi(["function addStake(uint32 unstakeDelaySec) payable", "function depositTo(address) payable"])

/**
 * The sample whose reads Base's `GasPriceOracle` needs: an L1 fee, with the storage of every contract it reads (the
 * oracle's proxy and `L1Block`'s fee parameters).
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const gasPriceOracleSample = (deployment: Deployment): Sample => ({
  call: {
    to: deployment.gas.gasPriceOracle,
    data: encodeFunctionData({ abi: gasPriceOracleAbi, functionName: "getL1Fee", args: [toHex(new Uint8Array(400))] })
  },
  keepStorage: () => true
})

// The account of the sample operation: a Kernel account of a fixed key, only ever on the fork.
const SAMPLE_OWNER = privateKeyToAccount(keccak256(toHex("bluechip devnet: Circle's paymaster sample")))

/**
 * Copies Circle's paymaster from `fork` into `bare`: on the fork, a new account's first operation (a call doing
 * nothing) paid in USDC through it, traced; on the bare chain, the paymaster's proxy and implementation with what
 * they read, and USDC's storage it read, then a deposit and a stake on the EntryPoint.
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const installCirclePaymaster = Effect.fnUntraced(
  function*(fork: Anvil["Service"], bare: Anvil["Service"], deployment: Deployment) {
    const paymaster = deployment.gas.circlePaymaster
    if (paymaster === null) return

    const client = createPublicClient({ chain: base, transport: http(fork.url) })
    const account = yield* fork.use(
      "building the sample account",
      () => KernelAccount.from({ client, owner: SAMPLE_OWNER })
    )
    yield* fork.setStorage(deployment.usdc, balanceSlot("USDC", account.address)!, BigInt(10_000_000))

    const operation = yield* fork.use("signing the sample operation", async () => {
      const unsigned = {
        sender: account.address,
        nonce: await account.getNonce(),
        ...(await account.getFactoryArgs()),
        callData: await account.encodeCalls([{ to: zeroAddress, value: BigInt(0), data: "0x" }]),
        callGasLimit: BigInt(200_000),
        verificationGasLimit: BigInt(2_000_000),
        preVerificationGas: BigInt(100_000),
        ...BASE_FEES
      }
      const paid = await Paymaster.circle({ token: "USDC", account }).getPaymasterData({
        ...unsigned,
        chainId: base.id,
        entryPointAddress: account.entryPoint.address,
        context: undefined
      } as never)
      const withPaymaster = { ...unsigned, ...paid, signature: "0x" } as UserOperation<"0.7">
      return { ...withPaymaster, signature: await account.signUserOperation(withPaymaster) } as UserOperation<"0.7">
    })

    const prestate = yield* prestateOf(fork, {
      from: ADMIN,
      to: deployment.entryPoint,
      data: encodeFunctionData({
        abi: entryPoint07Abi,
        functionName: "handleOps",
        args: [[toPackedUserOperation(operation)], ADMIN]
      })
    })

    // Every contract the operation ran gets its code (feeds are replaced after); the paymaster's proxy and its
    // implementation, and USDC, their storage.
    const implementation = yield* fork.use("eth_getStorageAt", (fork) =>
      fork.getStorageAt({
        address: paymaster,
        // ERC-1967's implementation slot.
        slot: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"
      }))
    const kept = new Set([paymaster, `0x${implementation?.slice(26)}`, deployment.usdc].map((a) => a.toLowerCase()))
    const accounts = new Map(
      Object.entries(prestate).flatMap(([address, state]) =>
        state.code === undefined || state.code === "0x" || address.toLowerCase() === account.address.toLowerCase()
          ? []
          : [[address, { code: state.code, storage: kept.has(address.toLowerCase()) ? state.storage ?? {} : {} }]]
      )
    )
    yield* copyAccounts(bare, accounts)

    yield* bare.setBalance(paymaster, BigInt(10) ** BigInt(18))
    yield* bare.impersonating(
      paymaster,
      bare.send("staking Circle's paymaster", {
        from: paymaster,
        to: deployment.entryPoint,
        value: BigInt(10) ** BigInt(17),
        data: encodeFunctionData({ abi: stakeAbi, functionName: "addStake", args: [86_400] })
      })
    )
    yield* bare.send("depositing for Circle's paymaster", {
      to: deployment.entryPoint,
      value: BigInt(10) ** BigInt(18),
      data: encodeFunctionData({ abi: stakeAbi, functionName: "depositTo", args: [paymaster] })
    })
  }
)
