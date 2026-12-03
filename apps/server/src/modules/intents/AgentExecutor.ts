import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { ChainError } from "@bluechip/chain/ChainError"
import { callBundler } from "@bluechip/chain/ChainTelemetry"
import { baseFees } from "@bluechip/chain/gas/Fees"
import { feeCall, routeCalls } from "@bluechip/chain/market/Calls"
import { shapeOf } from "@bluechip/chain/market/Candidates"
import { priceUpdateCalls, sourcedStocks } from "@bluechip/chain/market/Prices"
import { agentAssets, MAX_LEGS } from "@bluechip/chain/policies/AgentConfig"
import { simulateAsAgent } from "@bluechip/chain/policies/Simulate"
import type { Payer } from "@bluechip/domain/gas/Gas"
import type { Decision, Leg } from "@bluechip/domain/intents/Intent"
import type { Quote } from "@bluechip/domain/market/Market"
import { Usdc } from "@bluechip/domain/market/Units"
import { fairPrice } from "@bluechip/domain/policies/FairPrice"
import { configOf } from "@bluechip/domain/policies/Policy"
import { scopeOf } from "@bluechip/domain/policies/Scope"
import { trade } from "@bluechip/domain/policies/Trade"
import { tradeSize } from "@bluechip/domain/policies/TradeSize"
import { venues } from "@bluechip/domain/policies/Venues"
import { legFees, routedAmounts } from "@bluechip/domain/trading/Fees"
import { RoutePlan, unsplitFor } from "@bluechip/domain/trading/Route"
import * as Grant from "@namera-ai/sdk/Grant"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import type { Address, Hex } from "viem"
import { getUserOperationHash } from "viem/account-abstraction"
import { Database } from "../../platform/db/Database.ts"
import { Namera } from "../../platform/namera/Namera.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { AgentSessions, contractsOf, type SessionRow } from "../agents/AgentSessions.ts"
import { agents } from "../agents/tables.ts"
import { PriceReports } from "../market/PriceReports.ts"
import { Quoter } from "../market/Quoter.ts"
import { type PlannedRoute, RoutePlanner } from "../routing/RoutePlanner.ts"
import { type Receipt, toReceipt } from "../signing/OwnerOperations.ts"

// How long until an intent that waits is decided again.
const RETRY = {
  pricesPaused: Duration.minutes(15),
  pricesStale: Duration.minutes(15),
  noGas: Duration.minutes(10),
  gasPrice: Duration.minutes(10),
  unavailable: Duration.minutes(1)
} as const

// Bundlers refuse an operation whose daily limits roll over before it lands: nothing is sent in a UTC day's last
// minute.
const DAY_END_MARGIN_SECONDS = 60

// A session's fair-price collar when it has none: the policy's default.
const DEFAULT_COLLAR_BPS = 100

/** The gas an agent's operation is sent with, from its simulation. */
export interface AgentGas {
  readonly callGasLimit: bigint
  readonly verificationGasLimit: bigint
  readonly preVerificationGas: bigint
}

/**
 * Trades decided for an agent, together: what the pipeline decided, and, when they pass, a quote and a planned route
 * per leg, the calls of them all and the gas to send them with in one operation.
 */
export interface Decided {
  readonly decision: Decision
  readonly quotes?: ReadonlyArray<Quote> | undefined
  readonly routes?: ReadonlyArray<PlannedRoute> | undefined
  /** The most per gas at the market now, whoever pays: what the gas budget's hold is priced at. */
  readonly maxFeePerGas?: bigint | undefined
  readonly calls?: ReadonlyArray<{ readonly to: Address; readonly data: Hex }> | undefined
  readonly gas?: AgentGas | undefined
}

/** An agent's operation, signed and hashed: `send` hands it to the bundler, `wait` follows it to its receipt. */
interface SignedOperation {
  readonly hash: Hex
  readonly nonce: bigint
  readonly send: Effect.Effect<Hex, ChainError>
  readonly wait: Effect.Effect<Receipt | undefined>
}

/** Agents' trades: decided against their policies, then signed and sent with their session keys. */
export class AgentExecutor extends Context.Service<AgentExecutor, {
  /**
   * What the pipeline decides for an agent's trades sent in one operation (one leg per stock), without sending them.
   * First, bluechip's trading switch: off for any of the legs' stocks, they are `Switched`. Then a leg over the agent's largest trade goes to you (routing, not enforcement: the contract would refuse the agent
   * anyway); then the waits (the day's last minute, prices bluechip can't trade on, no ETH for gas); then the agent's
   * onchain policies, by simulating the operation as the agent, which judge its legs' net result. `mayPayUsdc` says
   * whether its gas may end up paid in USDC (`GasPolicy.mayPayUsdc`): the agent's gas budget is then checked at the
   * market's fees, which it would be charged, rather than a sponsor's. bluechip's fee at `feeBps` is the operation's
   * last call (`legFees`): a paying buy routes its amount less its fee, and each route's plan carries its share.
   */
  readonly decide: (options: {
    readonly agentId: string
    readonly account: Address
    readonly session: SessionRow
    readonly legs: ReadonlyArray<Leg>
    readonly mayPayUsdc: boolean
    readonly feeBps: number
  }) => Effect.Effect<Decided, ChainError>
  /**
   * Signs the agent's operation and returns its hash before sending it, so the hash is stored first and a restart
   * waits for that operation instead of sending another.
   */
  readonly sign: (
    agentId: string,
    session: SessionRow,
    calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>,
    gas: AgentGas,
    payer: Payer
  ) => Effect.Effect<SignedOperation, ChainError>
  /** Waits for an agent operation already sent, after a restart. */
  readonly wait: (agentId: string, session: SessionRow, hash: Hex) => Effect.Effect<Receipt | undefined, ChainError>
}>()("@bluechip/server/AgentExecutor") {
  static readonly layer = Layer.effect(
    AgentExecutor,
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const namera = yield* Namera
      const quoter = yield* Quoter
      const planner = yield* RoutePlanner
      const sessions = yield* AgentSessions
      const db = yield* Database
      const switches = yield* Switches
      // Only where a price source takes reports (none yet: `PriceReports`).
      const reports = yield* Effect.serviceOption(PriceReports)

      // The agent's account, signing with its session key: a bundler client for its user operations.
      // Twice the latest base fee plus a small tip, as Base prices blocks. Namera's gas policy charges an operation's
      // maximum cost (gas × the most per gas) against the agent's daily gas budget, so a bundler's generous default
      // would spend it in one trade.
      // Alchemy's bundler sponsorship refuses any fee but zero, and charges the agent's gas budget nothing.
      const marketFees = async () => baseFees((await chain.client.getBlock()).baseFeePerGas ?? BigInt(0))
      const agentFees = (payer: Payer) => async () =>
        payer === "sponsored" && namera.sponsorship === "alchemy-bso"
          ? { maxFeePerGas: BigInt(0), maxPriorityFeePerGas: BigInt(0) }
          : await marketFees()

      // The agent's account signing with its session key on the agent's own lane.
      const agentClient = Effect.fnUntraced(
        function*(agentId: string, session: SessionRow, payer: Payer = "sponsored") {
          const signer = yield* sessions.signer(agentId, session)
          const [row] = yield* db.select({ lane: agents.lane }).from(agents)
            .where(eq(agents.id, agentId as `agent_${string}`)).pipe(Effect.orDie)
          const account = yield* chain.use(
            "agent account",
            () =>
              Grant.toAccount(chain.client, {
                grant: Grant.parse(session.grant!),
                signer,
                lane: row?.lane ?? 0,
                check: false
              })
          )
          return namera.bundlerClient(account as never, { payer, estimateFeesPerGas: agentFees(payer) })
        }
      )

      const receiptOf = Effect.fnUntraced(function*(client: Effect.Success<ReturnType<typeof agentClient>>, hash: Hex) {
        return yield* callBundler(
          "eth_getUserOperationReceipt",
          namera.provider,
          () => client.waitForUserOperationReceipt({ hash, timeout: 120_000 })
        ).pipe(Effect.map(toReceipt), Effect.orElseSucceed(() => undefined))
      })

      const decide = Effect.fn("AgentExecutor.decide")(function*(options: {
        readonly agentId: string
        readonly account: Address
        readonly session: SessionRow
        readonly legs: ReadonlyArray<Leg>
        readonly mayPayUsdc: boolean
        readonly feeBps: number
      }) {
        yield* Effect.annotateCurrentSpan({ "agent.id": options.agentId, "intent.legs": options.legs.length })
        const now = yield* DateTime.now
        const spec = options.session.spec
        const waitFor = (reason: keyof typeof RETRY | "dayEnding" | "gasSpent", until: DateTime.Utc): Decided => ({
          decision: { _tag: "Wait", reason, until }
        })

        const stocks = options.legs.flatMap((leg) => leg.side === "switch" ? [leg.symbol, leg.to] : [leg.symbol])
        const paused = yield* switches.require("trading", stocks).pipe(Effect.flip, Effect.option)
        if (paused._tag === "Some") {
          return { decision: { _tag: "Switched", reason: paused.value.reason } } satisfies Decided
        }

        const seconds = Math.floor(DateTime.toEpochMillis(now) / 1000)
        const intoDay = seconds % 86_400
        if (86_400 - intoDay <= DAY_END_MARGIN_SECONDS) {
          return waitFor("dayEnding", DateTime.makeUnsafe((seconds - intoDay + 86_400 + 5) * 1000))
        }

        const quoted = yield* Effect.forEach(options.legs, (leg) =>
          quoter.quote(
            "usdc" in leg.amount
              ? { symbol: leg.symbol, side: "buy", usdc: leg.amount.usdc }
              : { symbol: leg.symbol, side: "sell", shares: leg.amount.shares }
          )).pipe(Effect.result)
        if (quoted._tag === "Failure") return waitFor("unavailable", DateTime.addDuration(now, RETRY.unavailable))
        const quotes = quoted.success

        const largest = configOf(spec.policies, tradeSize)?.maxPerTrade
        if (largest !== undefined && quotes.some((quote) => quote.usdc > largest)) {
          return { decision: { _tag: "OverLargestTrade", maxPerTrade: largest } } satisfies Decided
        }

        const tradesWhilePaused = configOf(spec.policies, trade)?.tradeWhilePaused ?? false
        if (quotes.some((quote) => quote.reference.status === "stale")) {
          return waitFor("pricesStale", DateTime.addDuration(now, RETRY.pricesStale))
        }
        if (quotes.some((quote) => quote.reference.status === "paused") && !tradesWhilePaused) {
          return waitFor("pricesPaused", DateTime.addDuration(now, RETRY.pricesPaused))
        }

        // Without sponsorship, the account pays its own gas in ETH.
        if (namera.sponsorship === "none") {
          const eth = yield* chain.use("balance", (client) => client.getBalance({ address: options.account })).pipe(
            Effect.orElseSucceed(() => BigInt(1))
          )
          if (eth === BigInt(0)) return waitFor("noGas", DateTime.addDuration(now, RETRY.noGas))
        }

        // Each leg's route across the venues the agent may use, never looser than its collar.
        const allowed = configOf(spec.policies, venues)?.venues ?? ["pools"]
        const collarBps = configOf(spec.policies, fairPrice)?.collarBps ?? DEFAULT_COLLAR_BPS
        const feeLegs = options.legs.map((leg, index) => ({ side: leg.side, value: quotes[index]!.usdc }))
        const routed = routedAmounts(feeLegs, options.feeBps)
        const planLeg = (leg: Leg, split: boolean) =>
          planner.plan({
            tokenIn: leg.side === "buy" ? "USDC" : leg.symbol,
            tokenOut: leg.side === "buy" ? leg.symbol : leg.side === "switch" ? leg.to : "USDC",
            amountIn: routed[options.legs.indexOf(leg)] ?? ("usdc" in leg.amount ? leg.amount.usdc : leg.amount.shares),
            account: options.account,
            venues: allowed,
            collarBps,
            split
          })
        // A full wave whose splits pass the calls `TradeGuard` reads an operation sends the splits that gain least as
        // single routes instead.
        const planned = yield* Effect.forEach(options.legs, (leg) => planLeg(leg, true)).pipe(
          Effect.flatMap((first) => {
            const unsplit = unsplitFor(first.map((route) => route.plan), MAX_LEGS)
            return Effect.forEach(
              first,
              (route, index) => unsplit.includes(index) ? planLeg(options.legs[index]!, false) : Effect.succeed(route)
            )
          }),
          Effect.result
        )
        if (planned._tag === "Failure") return waitFor("unavailable", DateTime.addDuration(now, RETRY.unavailable))
        const fees = legFees(
          feeLegs.map((leg, index) => ({ ...leg, minOut: Usdc.make(planned.success[index]!.plan.route.minOut) })),
          options.feeBps
        )
        const routes = planned.success.map((route, index) => ({
          ...route,
          plan: new RoutePlan({ ...route.plan, fee: { bps: options.feeBps, usdc: fees[index]! } })
        }))
        const fee = fees.reduce((total, each) => total + each, BigInt(0))

        // A stock whose price source takes reports has the newest posted first, for every price the guard reads for
        // the agent, so it judges the trade at a fresh price.
        const sourced = sourcedStocks(deployment, agentAssets(deployment, spec))
        const reported = sourced.length === 0 || Option.isNone(reports)
          ? Result.succeed(new Map<string, Hex>())
          : yield* reports.value.reportsFor(sourced).pipe(Effect.result)
        if (Result.isFailure(reported)) {
          yield* Effect.logWarning(`Agent ${options.agentId}: no price report`, reported.failure)
          return waitFor("unavailable", DateTime.addDuration(now, RETRY.unavailable))
        }

        const calls = [
          ...priceUpdateCalls(deployment, reported.success),
          ...routes.flatMap((route) =>
            routeCalls(deployment, route.plan.route, { recipient: options.account, built: route.built })
          ),
          ...(fee > BigInt(0) ? [feeCall(deployment, fee)] : [])
        ]
        const shapes = routes.flatMap((route) => route.plan.route.legs.map(shapeOf))

        const client = yield* agentClient(options.agentId, options.session)
        const simulated = yield* simulateAsAgent(
          deployment,
          contractsOf(options.session),
          client as never,
          calls,
          { shapes, scope: scopeOf(spec.policies) },
          namera.provider
        )
        switch (simulated._tag) {
          case "Passes": {
            const gas = {
              callGasLimit: simulated.callGasLimit,
              verificationGasLimit: simulated.verificationGasLimit,
              // Base's share of the L1 data fee moves with fees between the simulation and the send: a tenth more.
              preVerificationGas: simulated.preVerificationGas + simulated.preVerificationGas / BigInt(10)
            }

            // The simulation doesn't price gas, but the gas policy charges the operation's maximum cost: when that
            // is more than the agent's gas budget has left, the trade waits instead of failing at the bundler.
            const market = yield* chain.use("market fees", marketFees)
            const fees = options.mayPayUsdc ? market : yield* chain.use("agent fees", agentFees("sponsored"))
            const maxCost = (gas.callGasLimit + gas.verificationGasLimit + gas.preVerificationGas) * fees.maxFeePerGas
            const status = yield* chain.use(
              "agent gas budget",
              (client) => Grant.getStatus(client, { grant: Grant.parse(options.session.grant!) })
            )
            const budget = status.limits.find((limit) => limit.kind === "gas")
            if (budget !== undefined && maxCost > budget.remaining) {
              return maxCost > budget.budget || budget.resetsAt === undefined
                ? waitFor("gasPrice", DateTime.addDuration(now, RETRY.gasPrice))
                : waitFor("gasSpent", DateTime.makeUnsafe(budget.resetsAt * 1000))
            }

            return {
              decision: { _tag: "Passes", callGasLimit: gas.callGasLimit },
              quotes,
              routes,
              maxFeePerGas: market.maxFeePerGas,
              calls,
              gas
            } satisfies Decided
          }
          case "Refused":
            return { decision: { _tag: "Refused", ...simulated.refusal } } satisfies Decided
          case "Retry":
            yield* Effect.logWarning(`Agent ${options.agentId}: simulation failed, retrying: ${simulated.reason}`)
            return waitFor("unavailable", DateTime.addDuration(now, RETRY.unavailable))
        }
      })

      const sign = Effect.fn("AgentExecutor.sign")(function*(
        agentId: string,
        session: SessionRow,
        calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>,
        gas: AgentGas,
        payer: Payer
      ) {
        const client = yield* agentClient(agentId, session, payer)
        const account = client.account!

        // The simulation ran sponsored, where Alchemy's bundler sponsorship asks no pre-verification gas (it settles
        // the overhead itself) and no paymaster checks a permit. Paid otherwise (USDC through Circle's paymaster),
        // only its call gas, with the swaps' floor, carries over: the bundler estimates the rest for that paymaster.
        // With every gas limit given, viem doesn't ask the bundler to estimate again.
        const limits = payer === "sponsored" ? gas : { callGasLimit: gas.callGasLimit }
        const prepared = yield* chain.use(
          "prepare agent operation",
          () => client.prepareUserOperation({ account, calls: [...calls], ...limits })
        )
        const signature = yield* Effect.tryPromise({
          try: () => account.signUserOperation(prepared as never),
          catch: (cause) => new ChainError({ operation: "sign agent operation", cause })
        })
        const hash = getUserOperationHash({
          chainId: chain.client.chain.id,
          entryPointAddress: account.entryPoint.address,
          entryPointVersion: account.entryPoint.version,
          userOperation: { ...prepared, signature } as never
        })

        // Sent exactly as signed: given no account, viem doesn't prepare the operation again.
        yield* Effect.annotateCurrentSpan("user_op.hash", hash)
        const send = callBundler(
          "eth_sendUserOperation",
          namera.provider,
          () =>
            client.sendUserOperation(
              {
                ...(prepared as object),
                account: null,
                signature,
                entryPointAddress: account.entryPoint.address
              } as never
            )
        )
        return { hash, nonce: prepared.nonce, send, wait: receiptOf(client, hash) }
      })

      const wait = Effect.fn("AgentExecutor.wait")(function*(agentId: string, session: SessionRow, hash: Hex) {
        yield* Effect.annotateCurrentSpan({ "agent.id": agentId, "user_op.hash": hash })
        return yield* receiptOf(yield* agentClient(agentId, session), hash)
      })

      return AgentExecutor.of({ decide, sign, wait })
    })
  )
}
