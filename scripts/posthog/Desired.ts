import { actions, cohorts } from "./Cohorts.ts"
import { counters } from "./Counters.ts"
import { funnels } from "./Funnels.ts"
import {
  agents,
  assistant,
  automations,
  engagement,
  growth,
  landing,
  money,
  names as nameInsights,
  plans,
  trading,
  webQuality
} from "./Insights.ts"
import { manualSteps, settings } from "./Settings.ts"
import { type DashboardSpec, ENVIRONMENTS, type InsightSpec, type PostHogDesired } from "./Spec.ts"

const names = (insights: ReadonlyArray<InsightSpec>) => insights.map((insight) => insight.name)

/**
 * Everything the project should say: its settings, actions, cohorts, insights, and the eleven dashboards once per
 * deployment, each filtered to its `environment` (the insights are shared; a dashboard's filter narrows its tiles).
 */
export const desired = (): PostHogDesired => {
  const top = counters
  // Each dashboard reads top down: its numbers for the week, then charts side by side, then funnels and tables across.
  const dashboards: ReadonlyArray<DashboardSpec> = [
    {
      name: "bluechip: Growth",
      description: "Visitors, sign-ups, activation to an agent's first trade, active people, retention and adoption.",
      insights: [
        ...names(top.growth),
        "Active people",
        "Visitors",
        "Sign-ups",
        "Sign-ups by country",
        "Activation",
        "Activation by source",
        "Activation, time to convert",
        "Feature adoption",
        "Retention: came back",
        "Retention: traded",
        "Retention: agents trading",
        "Stickiness"
      ]
    },
    {
      name: "bluechip: Landing",
      description: "The landing page's visitors and calls to action, brand downloads, and who goes on to sign up.",
      insights: [
        ...names(top.landing),
        "Landing visitors",
        "Landing calls to action",
        "Landing clicks by section",
        "Visitors by source",
        "Social links clicked",
        "Brand files downloaded",
        "Landing to app",
        "Paths from sign-up"
      ]
    },
    {
      name: "bluechip: Money",
      description: "Money in and out: first funding, deposits and withdrawals.",
      insights: [
        ...names(top.money),
        "Money in (USD)",
        "First funded per week",
        "Deposit sizes",
        "Withdrawals"
      ]
    },
    {
      name: "bluechip: Trading",
      description: "Value traded, traders, trade sizes, the routes trades took and the first trade.",
      insights: [
        ...names(top.trading),
        "Value traded by source",
        "Value traded by side",
        "Traders per day",
        "Trades per trader",
        "Trades by venue",
        "Why a route won",
        "Trade sizes",
        "Gas sponsored on trades",
        "Value traded by stock",
        "Quotes that failed",
        "First trade"
      ]
    },
    {
      name: "bluechip: Agents",
      description:
        "Agents made and locked, their templates, direction and where they trade, decisions, refusals, waits and approvals.",
      insights: [
        ...names(top.agents),
        "Agents created and locked",
        "People with an active agent",
        "Agents by template",
        "Agents by where they trade",
        "Agents by direction",
        "Decisions",
        "Intents ended by outcome",
        "Refused by kind",
        "Refused by rule",
        "Waits by reason",
        "Time to approve",
        "Agent creation",
        "Agent to first agent trade",
        "Approval"
      ]
    },
    {
      name: "bluechip: Names",
      description:
        "Names under bchip.eth claimed and shown on Base, public profiles, and agents made public, listed and copied.",
      insights: [
        ...names(top.names),
        "Names claimed, changed and released",
        "Names shown on Base",
        "Agents named",
        "Public profiles",
        "Agents made public or private",
        "Agents listed in the agent directory",
        "Agents copied by name",
        "Sign-up to a name"
      ]
    },
    {
      name: "bluechip: Automations",
      description: "Automations made, fired and skipped.",
      insights: [
        ...names(top.automations),
        "Automation fires by outcome",
        "Automation skips by reason",
        "Automations by trigger",
        "Automations by action",
        "Automation"
      ]
    },
    {
      name: "bluechip: Plans and settings",
      description:
        "What plans earn, limits reached, the plan and pricing pages, gas settings, exports and help articles.",
      insights: [
        ...names(top.plans),
        "Revenue from plans",
        "Plans paid",
        "Upgrades and lapses",
        "Pricing to checkout",
        "Limits reached",
        "People at a limit",
        "Plan page views",
        "Gas setting changes",
        "Exports",
        "Help articles read",
        "Limit to plan page"
      ]
    },
    {
      name: "bluechip: Assistant and LLM",
      description: "Conversations, tools and cards, and what the models cost.",
      insights: [
        ...names(top.assistant),
        "Conversations",
        "Messages per conversation",
        "Cards",
        "Tool calls",
        "LLM cost by feature",
        "Model mix",
        "LLM latency p95",
        "LLM error rate",
        "LLM cost per person",
        "Assistant to trade"
      ]
    },
    {
      name: "bluechip: Engagement and channels",
      description: "Notifications, push, Telegram, safety set-up and paths.",
      insights: [
        ...names(top.engagement),
        "Notifications sent and opened",
        "Notifications by channel",
        "Passkey failures",
        "Push opt-in",
        "Telegram",
        "Safety set-up",
        "Sign-up friction",
        "Paths to an agent",
        "Paths after a passkey failure"
      ]
    },
    {
      name: "bluechip: Web quality",
      description: "Web vitals, errors and rage clicks.",
      insights: [
        ...names(top.webQuality),
        "Exceptions",
        "API errors by endpoint",
        "LCP p75 by page",
        "INP p75 by page",
        "CLS p75 by page",
        "Rage clicks by page"
      ]
    }
  ]

  return {
    settings,
    actions,
    cohorts,
    insights: [
      ...Object.values(top).flat(),
      ...funnels,
      ...growth,
      ...landing,
      ...money,
      ...trading,
      ...agents,
      ...automations,
      ...nameInsights,
      ...plans,
      ...assistant,
      ...engagement,
      ...webQuality
    ],
    dashboards: ENVIRONMENTS.flatMap((environment) =>
      dashboards.map((dashboard) => ({ ...dashboard, key: `${dashboard.name} (${environment})`, environment }))
    ),
    manual: manualSteps
  }
}
