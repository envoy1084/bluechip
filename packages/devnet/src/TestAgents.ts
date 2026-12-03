/**
 * Agents on the devnet: an account owned by a software passkey, funded, with a v1 session locked for an agent (both
 * policies' configurations, the trade and gas limits, Circle's permit), and the agent sending its own operations on
 * its nonce lane through the worker's bundler, as bluechip's server will.
 *
 * @since 0.0.0
 */
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { sessionContracts } from "@bluechip/chain/Deployment"
import { paymasterFor, paysInUsdc } from "@bluechip/chain/gas/Paymasters"
import type { Call } from "@bluechip/chain/market/Calls"
import { type Refusal, refusalFrom } from "@bluechip/chain/policies/Refusals"
import { agentKey, agentSession, lockCalls, lockedGrant } from "@bluechip/chain/policies/Session"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Grant from "@namera-ai/sdk/Grant"
import type * as Paymaster from "@namera-ai/sdk/infra/Paymaster"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { type Address, type Chain, createPublicClient, type Hex, http, type Transport } from "viem"
import {
  type BundlerClient,
  createBundlerClient,
  type SmartAccount,
  type UserOperationReceipt,
  type WebAuthnAccount
} from "viem/account-abstraction"
import { generatePrivateKey, type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts"
import { base } from "viem/chains"
import { Devnet } from "./Devnet.ts"
import { DevnetError } from "./DevnetError.ts"
import { BASE_FEES } from "./Fees.ts"
import { type GasPayment, type TestAccount, TestAccounts } from "./TestAccounts.ts"

// On a fork, a first read goes on to Base through the RPC: a slow answer, not a failed one.
const TIMEOUT = 60_000

/**
 * A policy refused the agent's operation: in validation (the bundler dropped it) or in execution (it reverted).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.0
 */
export class AgentRefused extends Schema.TaggedError<AgentRefused>("@bluechip/devnet/TestAgents/AgentRefused")(
  "AgentRefused",
  {
    policy: Schema.String,
    error: Schema.NullOr(Schema.String),
    stock: Schema.NullOr(Schema.String),
    message: Schema.String
  }
) {}

/**
 * An agent with a locked session on a funded account. Experimental, as Namera's grants are.
 *
 * @stability experimental
 * @category models
 * @since 0.0.0
 */
export interface TestAgent {
  readonly account: Address
  readonly owner: WebAuthnAccount
  /** The account as its owner uses it, for the owner's operations (changing or removing the agent). */
  readonly owners: TestAccount
  /** The agent's session key. */
  readonly key: PrivateKeyAccount
  /** The agent's key in its policies (`agentKey`). */
  readonly agent: Hex
  /** The lane its session is bound to. */
  readonly lane: number
  readonly grant: Grant.Grant
  /** The agent's account under its grant, signing with its session key on its lane (or `sendsOn`'s). */
  readonly signer: SmartAccount
  /** The bundler's client for the agent's account, paying gas from the account's ETH (for `simulateAsAgent`). */
  readonly bundler: BundlerClient<Transport, Chain | undefined, SmartAccount>
  /** Sends `calls` as one operation of the agent and waits for it to land. */
  readonly send: (
    calls: ReadonlyArray<Call>,
    options?: { readonly callGasLimit?: bigint | undefined; readonly gas?: GasPayment | undefined }
  ) => Effect.Effect<UserOperationReceipt, AgentRefused | DevnetError>
}

const refused = (refusal: Refusal) => new AgentRefused(refusal)

/**
 * Makes agents on the devnet. Experimental, as Namera's grants are.
 *
 * @stability experimental
 * @category services
 * @since 0.0.0
 */
export class TestAgents extends Context.Service<TestAgents, {
  /**
   * An account owned by `owner` (a new passkey by default), holding `funds` (by token, its own units) and 1 ETH,
   * whose owner locked a session for the agent `agentId` with `spec` on `lane` (0 by default), its key sending on that
   * lane (or on `sendsOn`, to see the guard refuse another lane). With `on`, another agent of that agent's account instead: its
   * owner locks a second session, and nothing is funded again.
   */
  readonly make: (options: {
    readonly spec: AgentSpec
    readonly agentId?: string | undefined
    readonly lane?: number | undefined
    readonly sendsOn?: number | undefined
    readonly funds?: Partial<Record<RouteToken, bigint>> | undefined
    readonly on?: TestAgent | undefined
    readonly owner?: WebAuthnAccount | undefined
  }) => Effect.Effect<TestAgent, DevnetError>
}>()("@bluechip/devnet/TestAgents") {
  /**
   * @since 0.0.0
   */
  static readonly layer = Layer.effect(
    TestAgents,
    Effect.gen(function*() {
      const devnet = yield* Devnet
      const deployment = yield* ChainDeployment
      const chain = yield* ChainClient
      const accounts = yield* TestAccounts
      const client = createPublicClient({ chain: base, transport: http(devnet.rpcUrl, { timeout: TIMEOUT }) })
      const use = <A>(operation: string, f: () => Promise<A>) =>
        Effect.tryPromise({ try: f, catch: (cause) => new DevnetError({ operation, cause }) })
      const bundlerFor = (account: SmartAccount, paymaster?: Paymaster.Paymaster) =>
        createBundlerClient({
          account,
          client,
          transport: http(devnet.bundlerUrl, { timeout: TIMEOUT }),
          pollingInterval: 100,
          userOperation: { estimateFeesPerGas: async () => BASE_FEES },
          ...(paymaster === undefined ? {} : { paymaster })
        })

      const make = Effect.fn("TestAgents.make")(function*(options: {
        readonly spec: AgentSpec
        readonly agentId?: string | undefined
        readonly lane?: number | undefined
        readonly sendsOn?: number | undefined
        readonly funds?: Partial<Record<RouteToken, bigint>> | undefined
        readonly on?: TestAgent | undefined
        readonly owner?: WebAuthnAccount | undefined
      }) {
        const owners = options.on === undefined
          ? yield* accounts.make({ owner: options.owner, funds: options.funds })
          : options.on.owners

        // The owner's first operation deploys the account and locks the session, writing both configurations.
        const agent = agentKey(options.agentId ?? `agent_${crypto.randomUUID()}`)
        const lane = options.lane ?? 0
        const key = privateKeyToAccount(generatePrivateKey())
        const session = agentSession({
          deployment,
          spec: options.spec,
          agent: { key: agent, lane },
          signer: key.address,
          validUntil: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60
        })
        yield* owners.send(lockCalls(session)).pipe(
          Effect.mapError((error) => new DevnetError({ operation: "locking the session", cause: error.cause }))
        )

        const grant = yield* lockedGrant(owners.smartAccount, session).pipe(
          Effect.provideService(ChainClient, chain),
          Effect.mapError((cause) => new DevnetError({ operation: "reading the grant", cause }))
        )
        const signer = yield* use(
          "building the agent's account",
          () => Grant.toAccount(client, { grant, signer: key, lane: options.sendsOn ?? lane, check: false })
        )
        const bundlers = {
          eth: bundlerFor(signer),
          circle: paysInUsdc(deployment) ? bundlerFor(signer, paymasterFor(deployment, "usdc", signer)) : undefined
        }

        const send: TestAgent["send"] = Effect.fnUntraced(function*(calls, sendOptions = {}) {
          const bundler = bundlers[sendOptions.gas ?? "eth"]
          if (bundler === undefined) {
            return yield* new DevnetError({ operation: "sending", cause: `no paymaster on ${deployment.network}` })
          }
          const receipt = yield* Effect.tryPromise({
            try: async () => {
              const hash = await bundler.sendUserOperation({
                calls: calls.map((call) => ({ to: call.to, data: call.data })),
                ...(sendOptions.callGasLimit === undefined ? {} : { callGasLimit: sendOptions.callGasLimit })
              })
              return await bundler.waitForUserOperationReceipt({ hash, timeout: 30_000 })
            },
            catch: (cause) => {
              const refusal = refusalFrom(deployment, sessionContracts(deployment), cause)
              return refusal === undefined
                ? new DevnetError({ operation: "sending as the agent", cause })
                : refused(refusal)
            }
          })
          if (receipt.success) return receipt
          const refusal = refusalFrom(deployment, sessionContracts(deployment), receipt.reason)
          return yield* refusal === undefined
            ? new DevnetError({ operation: "sending as the agent", cause: receipt.reason ?? "reverted" })
            : refused(refusal)
        })

        return {
          account: owners.account,
          owner: owners.owner,
          owners,
          key,
          agent,
          lane,
          grant,
          signer,
          bundler: bundlers.eth,
          send
        }
      })

      return TestAgents.of({ make })
    })
  )
}
