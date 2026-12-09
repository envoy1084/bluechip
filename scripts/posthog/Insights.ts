import { CAME_BACK, FUNDED, MONEY_IN } from "./Cohorts.ts"
import { action, event, paths, retention, stickiness, trends, where } from "./Queries.ts"
import type { InsightSpec } from "./Spec.ts"

const insight = (name: string, description: string, query: InsightSpec["query"]): InsightSpec => ({
  name,
  description,
  query
})

/** Growth: visitors, sign-ups, active people, retention and stickiness. */
export const growth: ReadonlyArray<InsightSpec> = [
  insight("Visitors", "Unique visitors per day.", () => trends([event("$pageview", { math: "dau" })])),
  insight("Sign-ups", "Sign-ups per day.", () => trends([event("signed_up")])),
  insight(
    "Sign-ups by country",
    "Sign-ups by the country of a person's first visit.",
    () =>
      trends([event("signed_up")], {
        breakdown: { by: "$initial_geoip_country_code", type: "person" },
        display: "ActionsTable"
      })
  ),
  insight("Active people", "Daily, weekly and monthly active people.", () =>
    trends([
      event(null, { math: "dau", label: "Daily" }),
      event(null, { math: "weekly_active", label: "Weekly" }),
      event(null, { math: "monthly_active", label: "Monthly" })
    ])),
  insight(
    "Retention: came back",
    "Weekly: signed up, then signed in, traded or talked to the assistant.",
    (refs) => retention("signed_up", { action: refs.action(CAME_BACK) })
  ),
  insight(
    "Retention: traded",
    "Weekly: signed up, then a trade from any source.",
    () => retention("signed_up", { event: "trade_filled" })
  ),
  insight(
    "Retention: agents trading",
    "Unbounded weekly retention of agents' trades.",
    () => retention("agent_locked", { event: "trade_filled" }, { cumulative: true })
  ),
  insight("Stickiness", "Days per week people opened bluechip.", () => stickiness([event("$pageview")]))
]

/** Money: what people put in and take out. */
export const money: ReadonlyArray<InsightSpec> = [
  insight(
    "First funded per week",
    "People putting money in for the first time, weekly.",
    (refs) => trends([action(refs.action(FUNDED), { math: "dau" })], { interval: "week", from: "-12w" })
  ),
  insight(
    "Money in (USD)",
    "Dollars in per day: deposits, or the faucet on paper.",
    (refs) => trends([action(refs.action(MONEY_IN), { math: "sum", property: "usd" })], { display: "ActionsBar" })
  ),
  insight(
    "Deposit sizes",
    "Deposits by size range.",
    () => trends([event("deposit_detected")], { breakdown: { by: "usd_bucket" }, display: "ActionsPie" })
  ),
  insight(
    "Withdrawals",
    "Withdrawals asked for, sent and failed, per day.",
    () => trends([event("withdrawal_requested"), event("withdrawal_sent"), event("withdrawal_failed")])
  )
]

/** Trading: value traded, traders, sizes, and the routes trades took. */
export const trading: ReadonlyArray<InsightSpec> = [
  insight(
    "Value traded by source",
    "Sum of trade_filled.usd per day by who asked.",
    () =>
      trends([event("trade_filled", { math: "sum", property: "usd" })], {
        breakdown: { by: "source" },
        display: "ActionsBar"
      })
  ),
  insight(
    "Value traded by side",
    "Sum of trade_filled.usd per day, buys and sells.",
    () => trends([event("trade_filled", { math: "sum", property: "usd" })], { breakdown: { by: "side" } })
  ),
  insight(
    "Value traded by stock",
    "Sum of trade_filled.usd by stock.",
    () =>
      trends([event("trade_filled", { math: "sum", property: "usd" })], {
        breakdown: { by: "symbol" },
        display: "ActionsTable"
      })
  ),
  insight(
    "Traders per day",
    "People with a filled trade each day.",
    () => trends([event("trade_filled", { math: "dau" })])
  ),
  insight(
    "Trades per trader",
    "Filled trades over distinct traders, per day.",
    () => trends([event("trade_filled"), event("trade_filled", { math: "dau" })], { formula: "A / B" })
  ),
  insight(
    "Trade sizes",
    "Filled trades by size range.",
    () => trends([event("trade_filled")], { breakdown: { by: "usd_bucket" }, display: "ActionsPie" })
  ),
  insight(
    "Trades by venue",
    "Filled trades by the venue their route took (split: across two).",
    () => trends([event("trade_filled")], { breakdown: { by: "venue" }, display: "ActionsBar" })
  ),
  insight(
    "Why a route won",
    "Filled trades by why their route was chosen.",
    () => trends([event("trade_filled")], { breakdown: { by: "route_choice" }, display: "ActionsPie" })
  ),
  insight(
    "Gas sponsored on trades",
    "Filled trades whose gas was sponsored, %.",
    () =>
      trends([event("trade_filled", { where: [where("gas_sponsored", true)] }), event("trade_filled")], {
        formula: "A / B * 100"
      })
  ),
  insight(
    "Quotes that failed",
    "Quotes for your own trades that failed, by why.",
    () => trends([event("quote_failed")], { breakdown: { by: "reason" } })
  )
]

/** Agents: made, locked, templates, refusals and approvals. */
export const agents: ReadonlyArray<InsightSpec> = [
  insight(
    "Agents created and locked",
    "Agents created and locked onchain, weekly.",
    () => trends([event("agent_created"), event("agent_locked")], { interval: "week", from: "-12w" })
  ),
  insight(
    "Agents by template",
    "Agents locked by template.",
    () => trends([event("agent_locked")], { breakdown: { by: "template" }, display: "ActionsPie" })
  ),
  insight(
    "Agents by where they trade",
    "Agents locked at the best price across exchanges, or on Aerodrome only.",
    () => trends([event("agent_locked")], { breakdown: { by: "where" }, display: "ActionsPie" })
  ),
  insight(
    "Agents by direction",
    "Agents locked to buy, sell, or both.",
    () => trends([event("agent_locked")], { breakdown: { by: "direction" }, display: "ActionsPie" })
  ),
  insight(
    "People with an active agent",
    "Weekly active people who have an agent active.",
    () => trends([event(null, { math: "weekly_active", where: [where("active_agents_count", 0, "gt", "person")] })])
  ),
  insight(
    "Decisions",
    "What was decided on agents' and automations' trades.",
    () => trends([event("intent_decided")], { breakdown: { by: "decision" }, display: "ActionsBar" })
  ),
  insight(
    "Refused by rule",
    "Intents a rule refused, by the rule.",
    () => trends([event("intent_decided", { where: [where("decision", "refused")] })], { breakdown: { by: "policy" } })
  ),
  insight(
    "Refused by kind",
    "Intents refused, by kind: over its limits, a price check, prices or markets, not allowed, or a route that didn't add up.",
    () =>
      trends([event("intent_decided", { where: [where("decision", "refused")] })], {
        breakdown: { by: "refusal_kind" },
        display: "ActionsBar"
      })
  ),
  insight(
    "Waits by reason",
    "Intents told to wait, by why.",
    () =>
      trends([event("intent_decided", { where: [where("decision", "waits")] })], { breakdown: { by: "wait_reason" } })
  ),
  insight(
    "Intents ended by outcome",
    "How intents ended.",
    () => trends([event("intent_ended")], { breakdown: { by: "outcome" }, display: "ActionsBar" })
  ),
  insight(
    "Time to approve",
    "Median seconds from an approval asked to signed.",
    () => trends([event("approval_signed", { math: "median", property: "seconds_to_resolve" })])
  )
]

/** Automations: made, fired and skipped. */
export const automations: ReadonlyArray<InsightSpec> = [
  insight(
    "Automations by trigger",
    "Automations created by trigger.",
    () => trends([event("automation_created")], { breakdown: { by: "trigger" }, display: "ActionsBar" })
  ),
  insight(
    "Automations by action",
    "Automations created by action.",
    () => trends([event("automation_created")], { breakdown: { by: "action" }, display: "ActionsPie" })
  ),
  insight(
    "Automation fires by outcome",
    "What automation runs did.",
    () => trends([event("automation_fired")], { breakdown: { by: "outcome" } })
  ),
  insight(
    "Automation skips by reason",
    "Runs skipped: the condition that failed, nothing to trade, the plan's limit, a switch or a paused agent.",
    () => trends([event("automation_skipped")], { breakdown: { by: "reason" } })
  )
]

/** Names under bchip.eth: claimed, changed and released, shown on Base, public profiles, and agents' names. */
export const names: ReadonlyArray<InsightSpec> = [
  insight(
    "Names claimed, changed and released",
    "Names under bchip.eth claimed, changed to another and released, per day.",
    () => trends([event("name_claimed"), event("name_changed"), event("name_released")])
  ),
  insight(
    "Names shown on Base",
    "Names set as the account's primary name on Base, once the transaction landed.",
    () => trends([event("name_on_base")])
  ),
  insight(
    "Public profiles",
    "Profile settings saved, by whether the profile is public and shows what it holds.",
    () => trends([event("profile_published")], { breakdown: { by: "public" }, display: "ActionsBar" })
  ),
  insight(
    "Agents named",
    "Agents given their own name under their owner's, by whether the owner chose the label.",
    () => trends([event("agent_named")], { breakdown: { by: "chosen" }, display: "ActionsBar" })
  ),
  insight(
    "Agents made public or private",
    "An agent's name turned public or private.",
    () => trends([event("agent_made_public")], { breakdown: { by: "public" }, display: "ActionsBar" })
  ),
  insight(
    "Agents listed in the agent directory",
    "Agents listed on ERC-8004, at their lock or later.",
    () => trends([event("agent_listed")], { breakdown: { by: "at_lock" }, display: "ActionsBar" })
  ),
  insight(
    "Agents copied by name",
    "Public agents copied as someone's own, per day.",
    () => trends([event("agent_copied")])
  )
]

/** The assistant and its models' cost, latency and errors. */
export const assistant: ReadonlyArray<InsightSpec> = [
  insight(
    "Conversations",
    "Conversations started by surface.",
    () => trends([event("conversation_started")], { breakdown: { by: "surface" } })
  ),
  insight(
    "Messages per conversation",
    "Messages over conversations started, per day.",
    () => trends([event("message_sent"), event("conversation_started")], { formula: "A / B" })
  ),
  insight(
    "Tool calls",
    "Assistant tool calls by tool.",
    () => trends([event("tool_called")], { breakdown: { by: "tool" }, display: "ActionsTable" })
  ),
  insight(
    "Cards",
    "Cards shown, confirmed and dismissed.",
    () => trends([event("card_shown"), event("card_confirmed"), event("card_dismissed")])
  ),
  insight(
    "LLM cost by feature",
    "Model cost per day (USD) by feature.",
    () =>
      trends([event("$ai_generation", { math: "sum", property: "$ai_total_cost_usd" })], {
        breakdown: { by: "$ai_span_name" },
        display: "ActionsBar"
      })
  ),
  insight(
    "LLM cost per person",
    "The 20 people whose assistant costs most (USD).",
    () =>
      trends([event("$ai_generation", { math: "sum", property: "$ai_total_cost_usd" })], {
        breakdown: { by: "distinct_id", type: "hogql", limit: 20 },
        display: "ActionsTable"
      })
  ),
  insight(
    "LLM latency p95",
    "95th percentile model latency (s) by model.",
    () =>
      trends([event("$ai_generation", { math: "p95", property: "$ai_latency" })], { breakdown: { by: "$ai_model" } })
  ),
  insight(
    "LLM error rate",
    "Model calls that failed, %.",
    () =>
      trends([event("$ai_generation", { where: [where("$ai_is_error", true)] }), event("$ai_generation")], {
        formula: "A / B * 100"
      })
  ),
  insight(
    "Model mix",
    "Model calls by model.",
    () => trends([event("$ai_generation")], { breakdown: { by: "$ai_model" }, display: "ActionsPie" })
  )
]

/** Notifications, channels and the paths people take. */
export const engagement: ReadonlyArray<InsightSpec> = [
  insight(
    "Notifications sent and opened",
    "Notifications sent and opened, per day.",
    () => trends([event("notification_sent"), event("notification_opened")])
  ),
  insight(
    "Notifications by channel",
    "Notifications sent by channel.",
    () => trends([event("notification_sent")], { breakdown: { by: "channel" } })
  ),
  insight(
    "Passkey failures",
    "Failed passkey prompts by reason.",
    () => trends([event("passkey_prompt_failed")], { breakdown: { by: "reason" } })
  ),
  insight("Paths from sign-up", "Where people go after signing up.", () => paths({ from: "signed_up" })),
  insight("Paths to an agent", "How people get to locking an agent.", () => paths({ to: "agent_locked" })),
  insight(
    "Paths after a passkey failure",
    "What people do after a passkey prompt fails.",
    () => paths({ from: "passkey_prompt_failed" })
  )
]

/** Plans and settings: what plans earn, limits reached, the plan and pricing pages, gas settings, exports and help. */
export const plans: ReadonlyArray<InsightSpec> = [
  insight(
    "Revenue from plans",
    "Dollars paid for plans, by plan.",
    () =>
      trends([event("plan_paid", { math: "sum", property: "usd" })], {
        breakdown: { by: "plan" },
        display: "ActionsBar"
      })
  ),
  insight(
    "Plans paid",
    "Payments that landed, by plan and period.",
    () => trends([event("plan_paid")], { breakdown: { by: "period" }, display: "ActionsBar" })
  ),
  insight(
    "Upgrades and lapses",
    "People moving onto a larger plan, and paid plans running out.",
    () => trends([event("plan_upgraded"), event("plan_lapsed")], { interval: "week", from: "-12w" })
  ),
  insight(
    "Pricing to checkout",
    "The pricing page looked at, purchases begun before Face ID, and payments that landed.",
    () => trends([event("pricing_viewed"), event("checkout_started"), event("plan_paid")], { interval: "week" })
  ),
  insight(
    "Limits reached",
    "Refusals at the plan's limit, by entitlement.",
    () => trends([event("limit_reached")], { breakdown: { by: "entitlement" }, display: "ActionsBar" })
  ),
  insight(
    "People at a limit",
    "People refused at a limit each week.",
    () => trends([event("limit_reached", { math: "dau" })], { interval: "week", from: "-12w" })
  ),
  insight(
    "Plan page views",
    "The plan page opened, by the page before it.",
    () => trends([event("plan_viewed")], { breakdown: { by: "from" }, display: "ActionsTable" })
  ),
  insight(
    "Gas setting changes",
    "Gas settings chosen.",
    () => trends([event("gas_mode_changed")], { breakdown: { by: "to" }, display: "ActionsPie" })
  ),
  insight(
    "Exports",
    "Exports made, by what they hold.",
    () => trends([event("export_created")], { breakdown: { by: "kind" }, display: "ActionsBar" })
  ),
  insight(
    "Help articles read",
    "Help articles opened, by article.",
    () => trends([event("help_article_viewed")], { breakdown: { by: "slug" }, display: "ActionsTable" })
  )
]

/** The landing page: its calls to action, the brand page's downloads, and who goes on to the app. */
export const landing: ReadonlyArray<InsightSpec> = [
  insight(
    "Landing visitors",
    "Unique visitors to the landing page per day.",
    () => trends([event("$pageview", { math: "dau", where: [where("$pathname", "/")] })])
  ),
  insight(
    "Landing calls to action",
    "Calls to action clicked, by which.",
    () => trends([event("landing_cta_clicked")], { breakdown: { by: "cta" }, display: "ActionsBar" })
  ),
  insight(
    "Landing clicks by section",
    "Calls to action clicked, by the section they're in.",
    () => trends([event("landing_cta_clicked")], { breakdown: { by: "section" }, display: "ActionsPie" })
  ),
  insight(
    "Social links clicked",
    "bluechip's links elsewhere followed, by site.",
    () => trends([event("social_link_clicked")], { breakdown: { by: "site" }, display: "ActionsBar" })
  ),
  insight(
    "Brand files downloaded",
    "Logo files saved from the brand page, by file.",
    () => trends([event("brand_file_downloaded")], { breakdown: { by: "file" }, display: "ActionsTable" })
  ),
  insight(
    "Visitors by source",
    "Unique visitors by the UTM source they arrived with.",
    () =>
      trends([event("$pageview", { math: "dau" })], {
        breakdown: { by: "$initial_utm_source", type: "person" },
        display: "ActionsTable"
      })
  )
]

const vital = (metric: string) =>
  insight(
    `${metric} p75 by page`,
    `75th percentile ${metric} by page.`,
    () =>
      trends([event("$web_vitals", { math: "p75", property: `$web_vitals_${metric}_value` })], {
        breakdown: { by: "$pathname" }
      })
  )

/** The web app's speed and errors. */
export const webQuality: ReadonlyArray<InsightSpec> = [
  vital("LCP"),
  vital("INP"),
  vital("CLS"),
  insight("Exceptions", "Errors the web app threw, per day.", () => trends([event("$exception")])),
  insight(
    "API errors by endpoint",
    "Errors the API answered, by endpoint group.",
    () => trends([event("api_error")], { breakdown: { by: "endpoint_group" } })
  ),
  insight(
    "Rage clicks by page",
    "Rage clicks per day by page.",
    () => trends([event("$rageclick")], { breakdown: { by: "$pathname" } })
  )
]
