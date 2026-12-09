import { FUNDED } from "./Cohorts.ts"
import { action, event, funnel, where } from "./Queries.ts"
import type { InsightSpec, Refs } from "./Spec.ts"

/** The funnels: where people drop off between the landing page, signing up, funding, an agent trading, and beyond. */
export const funnels: ReadonlyArray<InsightSpec> = (() => {
  // A step of the run's `Funded` action: a first deposit, or the faucet on paper.
  const funded = (refs: Refs) => action(refs.action(FUNDED), { label: "Funded" })
  const activation = (refs: Refs) => [
    event("$pageview"),
    event("signup_started"),
    event("signed_up"),
    event("eligibility_answered", { where: [where("answer", "eligible")] }),
    funded(refs),
    event("agent_locked", { where: [where("is_first", true)], label: "First agent" }),
    event("trade_filled", { where: [where("executor", "agent")], label: "First agent trade" })
  ]

  return [
    {
      name: "Activation",
      description: "The north star: from the landing page to an agent's first trade, 14 days.",
      query: (refs) => funnel(activation(refs), { window: [14, "day"] })
    },
    {
      name: "Activation by source",
      description: "The activation funnel by the first UTM source a person arrived with.",
      query: (refs) =>
        funnel(activation(refs), { window: [14, "day"], breakdown: { by: "$initial_utm_source", type: "person" } })
    },
    {
      name: "Activation, time to convert",
      description: "How long each activation step takes.",
      query: (refs) => funnel(activation(refs), { window: [14, "day"], timeToConvert: true })
    },
    {
      name: "Sign-up to a name",
      description: "Signed up, then claimed a name, then shown on Base, 7 days.",
      query: () => funnel([event("signed_up"), event("name_claimed"), event("name_on_base")], { window: [7, "day"] })
    },
    {
      name: "Sign-up friction",
      description: "Passkey prompt opened to signed up.",
      query: () => funnel([event("signup_started"), event("signed_up")], { window: [1, "day"] })
    },
    {
      name: "First trade",
      description: "A stock viewed to its trade filled, within a day.",
      query: () =>
        funnel(
          [event("stock_viewed"), event("trade_review_opened"), event("trade_signed"), event("trade_filled")],
          { window: [1, "day"] }
        )
    },
    {
      name: "Agent creation",
      description: "The agent flow opened to the agent locked onchain, within a day, by template.",
      query: () =>
        funnel(
          [event("agent_flow_started"), event("agent_step_completed"), event("agent_created"), event("agent_locked")],
          { window: [1, "day"], breakdown: { by: "template" } }
        )
    },
    {
      name: "Agent to first agent trade",
      description: "An agent locked to its first filled trade, 7 days.",
      query: () =>
        funnel(
          [
            event("agent_locked"),
            event("intent_created", { where: [where("executor", "agent")] }),
            event("trade_filled", { where: [where("executor", "agent")] })
          ],
          { window: [7, "day"] }
        )
    },
    {
      name: "Feature adoption",
      description: "Signed up, then each thing bluechip does: funded, an agent, an automation, an approval, Telegram.",
      query: (refs) =>
        funnel(
          [
            event("signed_up"),
            funded(refs),
            event("agent_locked"),
            event("automation_created"),
            event("approval_signed"),
            event("telegram_linked")
          ],
          { window: [30, "day"], from: "-90d" }
        )
    },
    {
      name: "Landing to app",
      description: "The landing page to a sign-up, within a day, by the call to action clicked.",
      query: () =>
        funnel(
          [
            event("$pageview", { where: [where("$pathname", "/")], label: "Landing page" }),
            event("landing_cta_clicked"),
            event("signup_started"),
            event("signed_up")
          ],
          { window: [1, "day"], breakdown: { by: "cta" } }
        )
    },
    {
      name: "Limit to plan page",
      description: "A plan's limit reached to the plan page opened, within a day, by entitlement.",
      query: () =>
        funnel([event("limit_reached"), event("plan_viewed")], {
          window: [1, "day"],
          breakdown: { by: "entitlement" }
        })
    },
    {
      name: "Approval",
      description: "An approval requested, opened and signed within 24 hours, by where it was opened.",
      query: () =>
        funnel([event("approval_requested"), event("approval_opened"), event("approval_signed")], {
          window: [24, "hour"],
          breakdown: { by: "entry" }
        })
    },
    {
      name: "Automation",
      description: "The automation editor opened to a trade it made, 14 days, by trigger.",
      query: () =>
        funnel(
          [
            event("automation_editor_opened"),
            event("automation_created"),
            event("automation_fired"),
            event("trade_filled", { where: [where("source", "automation")] })
          ],
          { window: [14, "day"], breakdown: { by: "trigger" } }
        )
    },
    {
      name: "Assistant to trade",
      description: "The assistant opened to a trade it proposed, filled, within a day.",
      query: () =>
        funnel(
          [
            event("assistant_opened"),
            event("message_sent"),
            event("tool_called", { where: [where("tool", "proposeTrade")] }),
            event("card_shown", { where: [where("kind", "trade")] }),
            event("card_confirmed"),
            event("trade_filled", { where: [where("source", "assistant")] })
          ],
          { window: [1, "day"] }
        )
    },
    {
      name: "Telegram",
      description: "Telegram linked to a trade confirmed there.",
      query: () =>
        funnel(
          [
            event("telegram_linked"),
            event("telegram_message"),
            event("card_confirmed", { where: [where("surface", "telegram")] }),
            event("trade_filled", { where: [where("source", "telegram")] })
          ],
          { window: [14, "day"] }
        )
    },
    {
      name: "Safety set-up",
      description: "Signed up to a second passkey and a recovery key, 30 days.",
      query: () =>
        funnel([event("signed_up"), event("passkey_added"), event("recovery_key_added")], {
          window: [30, "day"],
          from: "-90d"
        })
    },
    {
      name: "Push opt-in",
      description: "Signed up to push notifications on, 7 days.",
      query: () => funnel([event("signed_up"), event("push_enabled")], { window: [7, "day"] })
    }
  ]
})()
