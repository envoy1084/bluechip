// Deployment records, after Namera's (`namera/scripts/contracts/records.ts`): `Status.s.sol`'s `record(operator)` writes
// what the chain has (`contracts/deployments/<chainId>.json`); this adds the transaction that created each contract,
// from the latest broadcast run, and the source it was built from, and renders paper's addresses for `packages/chain`.
import { Schema } from "effect"
import { type Address, getAddress, type Hex, isAddressEqual, zeroAddress } from "viem"

const Hex = Schema.TemplateLiteral(["0x", Schema.String]).check(Schema.isPattern(/^0x[0-9a-fA-F]*$/))
const Address = Schema.TemplateLiteral(["0x", Schema.String]).check(Schema.isPattern(/^0x[0-9a-fA-F]{40}$/))

/** The transaction that created a contract, read back from the chain. */
export const DeploymentTransaction = Schema.Struct({
  transactionHash: Hex,
  blockNumber: Schema.Int,
  blockHash: Hex,
  deployer: Address
})
export type DeploymentTransaction = typeof DeploymentTransaction.Type

/** The source and compiler settings a contract was built with: they fix its bytecode and so its address. */
export const DeploymentSource = Schema.Struct({
  commit: Schema.String,
  compiler: Schema.String,
  evmVersion: Schema.String,
  optimizerRuns: Schema.Int,
  viaIR: Schema.Boolean
})
export type DeploymentSource = typeof DeploymentSource.Type

/** One contract on one chain: what `Status.s.sol` reads from it, then its creation and source. */
export const DeploymentRecord = Schema.Struct({
  artifact: Schema.String,
  args: Hex,
  address: Address,
  salt: Hex,
  initcodeHash: Hex,
  runtimeCodeHash: Hex,
  transaction: Schema.optionalKey(DeploymentTransaction),
  source: Schema.optionalKey(DeploymentSource)
})
export type DeploymentRecord = typeof DeploymentRecord.Type

/** Paper's exchange as `Status.s.sol` records it on Base Sepolia. */
export const PaperRecord = Schema.Struct({
  operator: Address,
  /** Paper's catalog, as `Catalogs` published it; the zero address before it is. */
  catalog: Address,
  usdc: Address,
  weth: Address,
  cbBtc: Address,
  feedWriter: Address,
  sequencerFeed: Address,
  ethFeed: Address,
  cbBtcFeed: Address,
  factory: Address,
  router: Address,
  quoter: Address,
  aggregator: Address,
  allowanceHolder: Address,
  settler: Address,
  usdcWethPool: Address,
  usdcCbBtcPool: Address,
  stocks: Schema.Record(
    Schema.String,
    Schema.Struct({ token: Address, feed: Address, pool: Address, wethPool: Address, cbBtcPool: Address })
  )
})
export type PaperRecord = typeof PaperRecord.Type

/** `contracts/out/predicted/84532.json`: where paper's contracts go for an operator, before it's deployed. */
export const PredictedPaper = Schema.Struct({
  chainId: Schema.Int,
  contracts: Schema.Record(Schema.String, Schema.Struct({ address: Address })),
  paper: PaperRecord
})
export type PredictedPaper = typeof PredictedPaper.Type

/** `contracts/deployments/<chainId>.json`. */
export const DeploymentFile = Schema.Struct({
  chainId: Schema.Int,
  contracts: Schema.Record(Schema.String, DeploymentRecord),
  paper: Schema.optionalKey(PaperRecord)
})
export type DeploymentFile = typeof DeploymentFile.Type

/** The parts of a Foundry broadcast run (`contracts/broadcast/<Script>/<chainId>/run-latest.json`) read here. */
export const BroadcastRun = Schema.Struct({
  transactions: Schema.Array(Schema.Struct({
    hash: Schema.NullOr(Hex),
    transactionType: Schema.String,
    contractAddress: Schema.NullOr(Address)
  }))
})
export type BroadcastRun = typeof BroadcastRun.Type

/** The transaction hash that created each recorded contract in `run`, by label. */
export const broadcastCreations = (file: DeploymentFile, run: BroadcastRun): ReadonlyMap<string, Hex> => {
  const hashes = new Map<string, Hex>()
  for (const [label, record] of Object.entries(file.contracts)) {
    const creation = run.transactions.find((transaction) =>
      transaction.transactionType === "CREATE2" && transaction.hash !== null && transaction.contractAddress !== null
      && isAddressEqual(transaction.contractAddress, record.address)
    )
    if (creation?.hash != null) hashes.set(label, creation.hash)
  }
  return hashes
}

/**
 * Each record of `file` with its creating transaction, when the run created it, and the source; a record that was
 * already complete for the same code is kept as it was (`previous`), and one whose code changed under its address is a
 * problem.
 */
export const completeRecords = (
  file: DeploymentFile,
  previous: DeploymentFile | undefined,
  created: ReadonlyMap<string, DeploymentTransaction>,
  source: (record: DeploymentRecord) => DeploymentSource
): { readonly file: DeploymentFile; readonly problems: ReadonlyArray<string> } => {
  const problems: Array<string> = []
  const contracts: Record<string, DeploymentRecord> = {}
  for (const [label, record] of Object.entries(file.contracts)) {
    const before = previous?.contracts[label]
    if (before !== undefined && isAddressEqual(before.address, record.address)) {
      if (before.runtimeCodeHash !== record.runtimeCodeHash) {
        problems.push(`${label}: the code on chain differs from the recorded code`)
      }
      contracts[label] = before
      continue
    }
    const transaction = created.get(label)
    contracts[label] = {
      ...record,
      address: getAddress(record.address),
      ...(transaction === undefined ? {} : { transaction }),
      source: source(record)
    }
  }
  return { file: { ...file, contracts }, problems }
}

/**
 * The generated `packages/chain/src/deployments/Sepolia.ts`, for dprint to format: from paper's deployment record, or
 * from its prediction before it's deployed (`predicted`).
 */
export const sepoliaModule = (
  file: {
    readonly contracts: Readonly<Record<string, { readonly address: string }>>
    readonly paper?: PaperRecord | undefined
  },
  predicted: boolean
): string => {
  const paper = file.paper
  if (paper === undefined) throw new Error("contracts: the record has no paper exchange")
  const pool = (address: string) => isAddressEqual(address as Address, zeroAddress) ? null : getAddress(address)
  // A contract by its name in the label, at its newest version: a changed contract gets a new label (`.v2`).
  const contract = (name: string): Address | undefined => {
    const versions = Object.keys(file.contracts)
      .flatMap((label) => {
        const match = new RegExp(`^bluechip\\.${name}\\.v(\\d+)$`).exec(label)
        return match === null ? [] : [{ label, version: Number(match[1]) }]
      })
      .sort((a, b) => b.version - a.version)
    const record = versions[0] === undefined ? undefined : file.contracts[versions[0].label]
    return record === undefined ? undefined : getAddress(record.address)
  }
  const addresses = {
    usdc: getAddress(paper.usdc),
    weth: getAddress(paper.weth),
    cbBtc: getAddress(paper.cbBtc),
    sequencerFeed: getAddress(paper.sequencerFeed),
    feedWriter: getAddress(paper.feedWriter),
    ethFeed: getAddress(paper.ethFeed),
    cbBtcFeed: getAddress(paper.cbBtcFeed),
    operator: getAddress(paper.operator),
    catalog: pool(paper.catalog),
    predicted,
    usdcWethPool: getAddress(paper.usdcWethPool),
    usdcCbBtcPool: getAddress(paper.usdcCbBtcPool),
    exchange: {
      factory: getAddress(paper.factory),
      router: getAddress(paper.router),
      quoter: getAddress(paper.quoter),
      aggregator: getAddress(paper.aggregator),
      allowanceHolder: getAddress(paper.allowanceHolder),
      settler: getAddress(paper.settler)
    },
    contracts: {
      catalogs: contract("catalogs"),
      tradeGuard: contract("trade-guard"),
      standardRules: contract("standard-rules"),
      slipstreamVenue: contract("slipstream-venue"),
      kyberVenue: contract("kyber-venue"),
      zeroExVenue: contract("zerox-venue"),
      recoveryDelayPolicy: contract("recovery-delay-policy")
    },
    stocks: Object.entries(paper.stocks)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([symbol, stock]) => ({
        symbol,
        token: getAddress(stock.token),
        feed: getAddress(stock.feed),
        pool: getAddress(stock.pool),
        wethPool: pool(stock.wethPool),
        cbBtcPool: pool(stock.cbBtcPool)
      }))
  }
  return [
    "/**",
    " * bluechip's deployment on Base Sepolia (paper money). Written by `node scripts/bin.ts contracts record --network",
    " * sepolia` from `contracts/deployments/84532.json`, or before paper is deployed by `contracts predict --network",
    " * sepolia` (`predicted`); do not edit.",
    " *",
    " * @since 0.0.0",
    " */",
    "",
    "/**",
    " * Every address paper's deploy placed on Base Sepolia.",
    " *",
    " * @stability unstable",
    " * @category addresses",
    " * @since 0.0.0",
    " */",
    `export const sepoliaAddresses = ${JSON.stringify(addresses, null, 2).replace(/"(\w+)":/g, "$1:")} as const`,
    ""
  ].join("\n")
}
