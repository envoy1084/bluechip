/**
 * Copying contracts from a fork of Base into the bare chain: what a call reads (`debug_traceCall`'s prestate: the
 * code of every account it touched, and the storage slots it read), or a contract's code alone.
 *
 * @since 0.0.0
 */
import * as Effect from "effect/Effect"
import { gunzipSync } from "node:zlib"
import type { Address, Hex } from "viem"
import { ADMIN } from "../Accounts.ts"
import type { Anvil, Transaction } from "../Anvil.ts"
import { DevnetError } from "../DevnetError.ts"

/**
 * What one traced call touched: each account's code and the storage slots it read.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Prestate = Record<string, { readonly code?: Hex; readonly storage?: Record<Hex, Hex> }>

/**
 * A call whose reads the devnet needs, and which accounts' storage to copy with them (the code of every account it
 * touched is copied).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface Sample {
  readonly call: Transaction
  readonly keepStorage: (address: string) => boolean
}

/**
 * What `call` reads on `node`.
 *
 * @stability unstable
 * @category reads
 * @since 0.0.0
 */
export const prestateOf = (node: Anvil["Service"], call: Transaction) =>
  node.request("debug_traceCall", [
    { from: call.from ?? ADMIN, gas: "0x1000000", to: call.to, data: call.data },
    "latest",
    { tracer: "prestateTracer" }
  ]).pipe(Effect.map((result) => result as Prestate))

// Accounts the devnet makes itself or the bare chain already runs: stock tokens and the B20 factory, Base's
// activation registry, and pools, which are minimal proxies (45 bytes) of the pool implementation.
const isCopied = (address: string, account: Prestate[string]) => {
  const lower = address.toLowerCase()
  if (account.code === undefined || account.code === "0x") return false
  if (lower.startsWith("0xb20000000000000000000")) return false
  if (lower === "0xb20f000000000000000000000000000000000000") return false
  if (lower.startsWith("0x845300000000000000000000")) return false
  return !account.code.startsWith("0x363d3d373d3d3d363d73")
}

/**
 * Copies what `samples` read on `fork` into `bare`, with the storage each sample keeps, and returns the accounts
 * copied.
 *
 * @stability unstable
 * @category copying
 * @since 0.0.0
 */
export const copyPrestate = Effect.fnUntraced(
  function*(fork: Anvil["Service"], bare: Anvil["Service"], samples: ReadonlyArray<Sample>) {
    const accounts = new Map<string, { readonly code: Hex; readonly storage: Record<Hex, Hex> }>()

    for (const sample of samples) {
      for (const [address, account] of Object.entries(yield* prestateOf(fork, sample.call))) {
        if (!isCopied(address, account)) continue
        const known = accounts.get(address) ?? { code: account.code!, storage: {} }
        const storage = sample.keepStorage(address) ? account.storage : {}
        accounts.set(address, { code: known.code, storage: { ...known.storage, ...storage } })
      }
    }

    yield* copyAccounts(bare, accounts)
    return [...accounts.keys()]
  }
)

/**
 * Writes each account's code and storage into `bare`.
 *
 * @stability unstable
 * @category copying
 * @since 0.0.0
 */
export const copyAccounts = Effect.fnUntraced(function*(
  bare: Anvil["Service"],
  accounts: ReadonlyMap<string, { readonly code: Hex; readonly storage: Record<Hex, Hex> }>
) {
  for (const [address, account] of accounts) {
    yield* bare.setCode(address as Address, account.code)
    for (const [slot, value] of Object.entries(account.storage)) {
      yield* bare.setStorage(address as Address, slot as Hex, value)
    }
  }
})

/**
 * Copies the runtime code of contracts that keep no state of their own (EntryPoint, Kernel, Namera, Multicall3).
 *
 * @stability unstable
 * @category copying
 * @since 0.0.0
 */
export const copyCode = Effect.fnUntraced(
  function*(fork: Anvil["Service"], bare: Anvil["Service"], addresses: ReadonlyArray<Address>) {
    for (const address of addresses) {
      const code = yield* fork.use("eth_getCode", (client) => client.getCode({ address }))
      if (code === undefined || code === "0x") {
        return yield* new DevnetError({ operation: "copying code", cause: `no code at ${address} on the fork` })
      }
      yield* bare.setCode(address, code)
    }
  }
)

/**
 * The storage `bare` holds for `address`, read from its state dump.
 *
 * @stability unstable
 * @category reads
 * @since 0.0.0
 */
export const dumpedStorage = Effect.fnUntraced(function*(bare: Anvil["Service"], address: Address) {
  const dump = yield* bare.dumpState
  const state = JSON.parse(gunzipSync(dump).toString()) as {
    readonly accounts: Record<string, { readonly storage?: Record<Hex, Hex> }>
  }
  return state.accounts[address.toLowerCase()]?.storage ?? {}
})
