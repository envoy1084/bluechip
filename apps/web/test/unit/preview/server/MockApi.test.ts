import { agentArtSeed } from "@bluechip/domain/art/Art"
import type { AgentId, RequestId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { setAgentsBehind } from "../../../../src/preview/panel/actions/agents.ts"
import type { ScenarioId } from "../../../../src/preview/world/cast.ts"
import { USER_ID } from "../../../../src/preview/world/cast.ts"
import { everyPage, PreviewApi } from "../../../fixtures/previewApi.ts"

// Every read a screen makes, answered by each scenario's world and decoded by the API's typed client: a change to the
// API that the mock doesn't follow fails here.
const SCENARIOS: ReadonlyArray<ScenarioId> = ["newPerson", "starter", "typical", "heavy"]

for (const scenario of SCENARIOS) {
  layer(PreviewApi.layer(scenario))(`the mock API, ${scenario}`, (it) => {
    describe("account and security", () => {
      it.effect("GET /account, passkeys, devices and recovery", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const me = yield* client.account.me()
          yield* client.account.passkeys()
          yield* client.account.devices()
          yield* client.accountRecovery.get()
          assert.strictEqual(me.user.id, USER_ID)
        }))

      it.effect("GET /audit, its export and the security log", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const log = yield* everyPage((pageToken) =>
            client.audit.list({ query: { pageSize: 100, ...(pageToken === undefined ? {} : { pageToken }) } })
          )
          yield* client.audit.export({ query: {} })
          const security = yield* everyPage((pageToken) =>
            client.audit.security({ query: { pageSize: 100, ...(pageToken === undefined ? {} : { pageToken }) } })
          )
          // The security log is the audit log's sign-ins, owners, recoveries and agents' keys.
          assert.deepStrictEqual(security.filter((entry) => !log.some((each) => each.id === entry.id)), [])
        }))

      it.effect("GET /transfers, /notifications, their settings and unread count, /channels, /push", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          yield* client.transfers.list({ query: {} })
          yield* client.notifications.list({ query: {} })
          yield* client.notifications.unreadCount()
          yield* client.notifications.settings()
          yield* client.channels.links()
          yield* client.push.key()
          const devices = yield* client.push.devices()
          assert.isArray(devices)
        }))
    })

    describe("names", () => {
      it.effect("GET /names/me, its suggestions and a check", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const mine = yield* client.names.mine()
          yield* client.names.suggest()
          const check = yield* client.names.check({ query: { handle: "Alice" } })
          assert.deepStrictEqual(
            [mine === null, check.handle, check.status],
            [scenario === "newPerson" || scenario === "starter", "alice", "taken"]
          )
        }))
    })

    describe("agents' names and profiles", () => {
      it.effect("GET /names/agents and each named agent's public profile", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const { names } = yield* client.names.agentNames()
          const profiles = yield* Effect.forEach(
            Object.values(names),
            (name) => client.public.agentProfile({ params: { label: name.replace(/\.bchip\.eth$/, "") } })
          )
          const missing = yield* Effect.flip(client.public.agentProfile({ params: { label: "nobody.nobody" } }))
          assert.deepStrictEqual(
            [
              Object.keys(names).length > 0,
              profiles.map((profile) => profile.name),
              profiles.filter((profile) => profile.check.status === "mismatch").length,
              missing._tag
            ],
            [
              scenario === "typical" || scenario === "heavy",
              Object.values(names),
              scenario === "heavy" ? 1 : 0,
              "NotFound"
            ]
          )
        }))
    })

    describe("public agents and copies", () => {
      it.effect("each named agent public with its rules, served while they check out; copies of the verified ones", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const labels = Object.values((yield* client.names.agentNames()).names).map((name) =>
            name.replace(/\.bchip\.eth$/, "")
          )
          const profiles = yield* Effect.forEach(labels, (label) => client.public.agentProfile({ params: { label } }))
          const specs = yield* Effect.forEach(
            labels,
            (label) => client.public.agentSpec({ params: { label } }).pipe(Effect.option)
          )
          const copies = yield* Effect.forEach(
            labels,
            (name) => client.names.copyPreview({ payload: { name } }).pipe(Effect.option)
          )
          const missing = yield* Effect.flip(client.names.copyPreview({ payload: { name: "nobody.nobody" } }))
          assert.deepStrictEqual(
            [
              profiles.every((profile) => profile.public && profile.can.length > 0),
              profiles.map((profile) => profile.specVerified),
              specs.map((spec) => spec._tag === "Some"),
              copies.map((copy) => copy._tag === "Some"),
              missing._tag
            ],
            [
              true,
              profiles.map((profile) => profile.check.status === "verified"),
              profiles.map((profile) => profile.check.status === "verified"),
              profiles.map((profile) => profile.check.status === "verified"),
              "NotFound"
            ]
          )
        }))
    })

    describe("ERC-8004", () => {
      it.effect("the first named agent is listed, with its registration file served by its seed", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const labels = Object.values((yield* client.names.agentNames()).names).map((name) =>
            name.replace(/\.bchip\.eth$/, "")
          )
          const profiles = yield* Effect.forEach(labels, (label) => client.public.agentProfile({ params: { label } }))
          const listed = profiles.filter((profile) => profile.erc8004 !== null)
          const me = yield* client.account.me()
          const agents = yield* client.agents.list()
          const firstId = Object.keys((yield* client.names.agentNames()).names)[0]
          const lane = agents.find((agent) => agent.id === firstId)?.lane
          const files = lane === undefined ?
            [] :
            [yield* client.public.erc8004Registration({ params: { seed: agentArtSeed(me.account.address, lane) } })]
          const missing = yield* Effect.flip(client.public.erc8004Registration({ params: { seed: "0x0-1" } }))
          assert.deepStrictEqual(
            [listed.length, files.map((file) => file.name), missing._tag],
            [labels.length > 0 ? 1 : 0, profiles.slice(0, files.length).map((profile) => profile.name), "NotFound"]
          )
        }))
    })

    describe("plan, gas, exports and switches", () => {
      it.effect("GET /plan, /gas, /exports and each export, /system/status", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const plan = yield* client.plans.mine()
          const gas = yield* client.gas.setting()
          const exports = yield* client.exports.list()
          yield* Effect.forEach(exports, (each) => client.exports.export({ params: { id: each.id } }))
          yield* client.system.status()
          yield* client.system.version()
          const billing = yield* client.billing.mine()
          assert.deepStrictEqual(
            [gas.sponsored.usedUsd, billing.plan],
            [plan.meters.find((meter) => meter.meter === "gas.sponsoredUsd")!.used, plan.plan]
          )
        }))

      it.effect("the admin console: the user, their usage, switches and audit trail", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const users = yield* client.admin.users({ query: {} })
          const usage = yield* client.admin.usage({ params: { id: USER_ID } })
          yield* client.admin.switches()
          yield* client.admin.audit({ params: { id: USER_ID }, query: { reason: "Checking a ticket" } })
          yield* client.adminAuth.me()
          const mine = yield* client.plans.mine()
          assert.deepStrictEqual([users.items.length, usage.overrides], [1, mine.overrides])
        }))
    })

    describe("market and money", () => {
      it.effect("GET /market, /portfolio, /performance and /activity", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          yield* client.market.status()
          const stocks = yield* client.market.stocks()
          yield* client.market.history({ params: { symbol: "NVDA" }, query: { range: "1M" } })
          yield* client.portfolio.portfolio()
          yield* client.portfolio.history()
          yield* client.performance.portfolio()
          yield* Effect.forEach(stocks, (stock) => client.performance.stock({ params: { symbol: stock.symbol } }))
          const activity = yield* everyPage((pageToken) =>
            client.activity.list({ query: { pageSize: 100, ...(pageToken === undefined ? {} : { pageToken }) } })
          )
          assert.isArray(activity)
        }))

      it.effect("GET /intents, each intent, its route once sent, its trade, and /approvals", () =>
        Effect.gen(function*() {
          const { client, store } = yield* PreviewApi
          const intents = yield* everyPage((pageToken) =>
            client.intents.list({ query: { pageSize: 100, ...(pageToken === undefined ? {} : { pageToken }) } })
          )
          yield* client.intents.approvals()
          const sent = store.world.market.intents.filter((record) => record.plan !== undefined)
          yield* Effect.forEach(intents, (intent) => client.intents.intent({ params: { id: intent.id } }))
          yield* Effect.forEach(sent, ({ intent }) => client.intents.route({ params: { id: intent.id } }))
          yield* Effect.forEach(
            store.world.market.trades,
            ({ trade }) => client.trades.trade({ params: { id: trade.id } })
          )
          assert.strictEqual(intents.length, store.world.market.intents.length)
        }))
    })

    describe("agents and automations", () => {
      it.effect("GET /agents, each agent, its usage, journal and sessions, and its performance", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const agents = yield* client.agents.list()
          yield* client.policies.catalog()
          yield* client.policies.templates()
          yield* Effect.forEach(agents, (agent) =>
            Effect.all([
              client.agents.agent({ params: { id: agent.id } }),
              client.agents.usage({ params: { id: agent.id } }),
              client.agents.journal({ params: { id: agent.id }, query: {} }),
              client.agents.sessions({ params: { id: agent.id } }),
              client.performance.agent({ params: { id: agent.id } }),
              client.automations.defaults({ params: { agentId: agent.id } })
            ]))
          assert.isArray(agents)
        }))

      it.effect("GET /automations, its catalog, each automation and its performance", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          yield* client.automations.catalog()
          const automations = yield* client.automations.list({ query: {} })
          yield* Effect.forEach(automations, (automation) =>
            Effect.all([
              client.automations.automation({ params: { id: automation.id } }),
              client.performance.automation({ params: { id: automation.id } })
            ]))
          assert.isArray(automations)
        }))
    })

    describe("the assistant", () => {
      it.effect("GET /assistant: conversations and each one, memories and the budget", () =>
        Effect.gen(function*() {
          const { client } = yield* PreviewApi
          const conversations = yield* client.assistant.conversations({ query: {} })
          yield* Effect.forEach(
            conversations.items,
            (conversation) => client.assistant.conversation({ params: { id: conversation.id } })
          )
          yield* client.assistant.memories({ query: {} })
          yield* client.assistant.exportMemories()
          const budget = yield* client.assistant.budget()
          assert.isDefined(budget)
        }))
    })
  })
}

// A passkey's answer as the browser gives it: preview's mock takes any.
const SIGNED = {
  id: "cHJldmlldw",
  rawId: "cHJldmlldw",
  type: "public-key",
  clientExtensionResults: {},
  response: { clientDataJSON: "e30", authenticatorData: "AAAA", signature: "AAAA" }
} as const

layer(PreviewApi.layer("typical"))("the mock API's changes, typical", (it) => {
  const requestId = () => crypto.randomUUID() as RequestId

  it.effect("POST /gas: the setting chosen is the one read back", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const changed = yield* client.gas.change({ payload: { requestId: requestId(), mode: "sponsoredOnly" } })
      const read = yield* client.gas.setting()
      assert.deepStrictEqual([changed.mode, read.mode], ["sponsoredOnly", "sponsoredOnly"])
    }))

  it.effect("POST /names/claim: within 30 days of the last change, refused with the day it can change", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const refused = yield* Effect.flip(client.names.claim({ payload: { requestId: requestId(), handle: "otter" } }))
      const mine = yield* client.names.mine()
      assert.deepStrictEqual(
        [refused._tag, refused._tag === "NameRefused" && refused.reason, mine?.name],
        ["NameRefused", "tooSoon", "bluefin.bchip.eth"]
      )
    }))

  it.effect("GET /names/resolve and POST /names/lookup: a bluechip account, outside names, and none", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const bob = yield* client.names.resolve({ query: { name: "bob" } })
      const nick = yield* client.names.resolve({ query: { name: "nick.eth" } })
      const old = yield* client.names.resolve({ query: { name: "oldwallet.eth" } })
      const nobody = yield* Effect.flip(client.names.resolve({ query: { name: "nobody.eth" } }))
      const looked = yield* client.names.lookup({ payload: { addresses: [nick.address] } })
      assert.deepStrictEqual(
        [
          bob.name,
          bob.bluechip,
          bob.source,
          nick.source,
          old.source,
          nobody._tag,
          looked.names[nick.address.toLowerCase()]
        ],
        ["bob.bchip.eth", true, "base", "anyChain", "ethereumOnly", "NotFound", "nick.eth"]
      )
    }))

  it.effect("POST /withdrawals: to a name, resolved; an Ethereum-only name refused until acknowledged", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const amount = Usdc.make(BigInt(1_000_000))
      const toBob = yield* client.transfers.prepareWithdrawal({
        payload: { requestId: requestId(), to: "bob", amount }
      })
      const refused = yield* Effect.flip(
        client.transfers.prepareWithdrawal({ payload: { requestId: requestId(), to: "oldwallet.eth", amount } })
      )
      const acknowledged = yield* client.transfers.prepareWithdrawal({
        payload: { requestId: requestId(), to: "oldwallet.eth", amount, acknowledged: true }
      })
      assert.deepStrictEqual(
        [toBob.withdrawal.toName, refused._tag, acknowledged.withdrawal.toName],
        ["bob.bchip.eth", "InvalidRequest", "oldwallet.eth"]
      )
    }))

  it.effect("POST /names/agents/:id: an agent's name turned off, then on again under the same label", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const before = (yield* client.names.agentNames()).names
      const [agentId, name] = Object.entries(before)[0]!
      const off = yield* client.names.setAgentName({ params: { id: agentId as AgentId }, payload: { on: false } })
      const on = yield* client.names.setAgentName({ params: { id: agentId as AgentId }, payload: { on: true } })
      assert.deepStrictEqual([off.name, on.name], [null, name])
    }))

  it.effect("POST /names/agents/copy: the first public agent as it is, the second fitted to the venues here", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const [first, second] = Object.values((yield* client.names.agentNames()).names)
      const a = yield* client.names.copyPreview({ payload: { name: first! } })
      const b = yield* client.names.copyPreview({ payload: { name: second! } })
      assert.deepStrictEqual(
        [a.from, a.verified, a.changes.map((change) => change.why), b.changes.map((change) => change.why)],
        [first, true, [], ["venueNotOffered"]]
      )
    }))

  it.effect("POST /names/agents/:id/erc8004 and its confirm: an unlisted public agent lands on ERC-8004", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const [, [agentId, name]] = Object.entries((yield* client.names.agentNames()).names)
      const label = name!.replace(/\.bchip\.eth$/, "")
      const before = yield* client.public.agentProfile({ params: { label } })
      const request = yield* client.names.prepareListing({
        params: { id: agentId as AgentId },
        payload: { requestId: requestId() }
      })
      yield* client.names.confirmListing({ params: { id: request.id }, payload: { credential: SIGNED } })
      const after = yield* client.public.agentProfile({ params: { label } })
      const again = yield* Effect.flip(
        client.names.prepareListing({ params: { id: agentId as AgentId }, payload: { requestId: requestId() } })
      )
      assert.deepStrictEqual(
        [before.erc8004, after.erc8004?.ensip25, after.erc8004?.agentId, again._tag],
        [null, true, "2001", "Forbidden"]
      )
    }))

  it.effect("POST /names/agents/:id/public: made private, its rules leave its profile and it can't be copied", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const [agentId, name] = Object.entries((yield* client.names.agentNames()).names)[0]!
      const label = name.replace(/\.bchip\.eth$/, "")
      yield* client.names.setAgentPublic({ params: { id: agentId as AgentId }, payload: { on: false } })
      const profile = yield* client.public.agentProfile({ params: { label } })
      const copy = yield* Effect.flip(client.names.copyPreview({ payload: { name } }))
      yield* client.names.setAgentPublic({ params: { id: agentId as AgentId }, payload: { on: true } })
      assert.deepStrictEqual([profile.public, profile.can, copy._tag], [false, [], "NotFound"])
    }))

  it.effect("POST /names/release: the name goes, and anyone can claim it again", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      yield* client.names.release({ payload: { requestId: requestId() } })
      const mine = yield* client.names.mine()
      const check = yield* client.names.check({ query: { handle: "bluefin" } })
      const claimed = yield* client.names.claim({ payload: { requestId: requestId(), handle: "bluefin" } })
      assert.deepStrictEqual([mine, check.status, claimed.name], [null, "available", "bluefin.bchip.eth"])
    }))

  it.effect("POST /exports: one more counted against the month's", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const before = yield* client.plans.mine()
      const made = yield* client.exports.create({
        payload: { requestId: requestId(), kind: "trades", format: "csv", taxYear: null }
      })
      const after = yield* client.plans.mine()
      const used = (plan: typeof before) => plan.meters.find((meter) => meter.meter === "exports")!.used
      assert.deepStrictEqual([made.status, used(after) - used(before)], ["building", 1])
    }))

  it.effect("POST /trades/route and /trades: your buy routed and prepared for Face ID", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const plan = yield* client.trades.route({
        payload: { tokenIn: "USDC", tokenOut: "AAPL", amountIn: 50_000_000n }
      })
      const request = yield* client.trades.prepare({
        payload: { requestId: requestId(), symbol: "AAPL", side: "buy", amount: { usdc: Usdc.make(50_000_000n) } }
      })
      assert.deepStrictEqual(
        [plan.route.tokenOut, plan.fee, request.quote.symbol],
        ["AAPL", { bps: 15, usdc: 74_887n }, "AAPL"]
      )
    }))

  it.effect("POST /billing/checkout and its confirm: Pro now, the unused Plus credited, paid once it lands", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const checkout = yield* client.billing.checkout({
        payload: { requestId: requestId(), plan: "pro", period: "month" }
      })
      const payment = yield* client.billing.confirm({
        params: { id: checkout.id },
        payload: { credential: SIGNED }
      })
      const billing = yield* client.billing.mine()
      assert.deepStrictEqual(
        [checkout.price, checkout.credit > 0n, checkout.amount, payment.status, billing.payments[0]!.id],
        [29_000_000n, true, Usdc.make(29_000_000n - checkout.credit), "pending", payment.id]
      )
    }))

  it.effect("POST /agents/upgrade and its confirm: the agents behind move to the latest rules engine", () =>
    Effect.gen(function*() {
      const { client, store } = yield* PreviewApi
      store.update((world) => {
        setAgentsBehind.def.apply(world, true)
      })
      const upgrade = yield* client.agents.upgradeAll({ payload: { requestId: requestId() } })
      const moved = yield* client.agents.confirmUpgradeAll({
        params: { id: upgrade.id },
        payload: { credential: SIGNED }
      })
      assert.deepStrictEqual(
        moved.map((agent) => [agent.status, agent.upgrade]),
        upgrade.agents.map((agent) => ["updating", agent.upgrade])
      )
    }))

  it.effect("POST /intents/preview and /intents: an agent's buy decided as its rules would", () =>
    Effect.gen(function*() {
      const { client, store } = yield* PreviewApi
      const agentId = store.cast.agents[0]!.id
      const leg = { symbol: "NVDA" as const, side: "buy" as const, amount: { usdc: Usdc.make(40_000_000n) } }
      const decision = yield* client.intents.preview({ payload: { agentId, leg } })
      const intent = yield* client.intents.create({ payload: { requestId: requestId(), agentId, leg } })
      assert.deepStrictEqual([decision._tag, "status" in intent && intent.status], ["Passes", "proposed"])
    }))

  it.effect("POST /intents/:id/approve: an approval prepared with the rest of its plan", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const waiting = yield* client.intents.approvals()
      const request = yield* client.intents.approve({
        params: { id: waiting[0]!.id },
        payload: { requestId: requestId() }
      })
      assert.strictEqual(request.intent.status, "awaitingSignature")
    }))

  it.effect("POST /admin: an override and a switch, read back by the plan and the system status", () =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      yield* client.admin.setOverride({
        params: { id: USER_ID },
        payload: { requestId: requestId(), key: "exports.perMonth", value: 9, until: null, reason: "A tax season" }
      })
      yield* client.admin.setSwitch({
        params: { name: "trading" },
        payload: { requestId: requestId(), on: false, stocks: ["NVDA"], reason: "A pool is moving" }
      })
      const plan = yield* client.plans.mine()
      const status = yield* client.system.status()
      assert.deepStrictEqual(
        [plan.entitlements["exports.perMonth"], status.off.map((each) => [each.name, each.stocks])],
        [9, [["trading", ["NVDA"]]]]
      )
    }))
})
