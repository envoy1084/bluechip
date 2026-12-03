/**
 * The events the web app sends to analytics: what a person looked at and opened, which only the browser knows.
 * Anything the server also learns (a sign-up, a trade, an approval) is the server's event instead, so ad blockers
 * never drop it. Web events never carry exact amounts.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Side } from "./Properties.ts"

/**
 * Every web event, by name (`_tag`). `$pageview` and `$exception` are PostHog's own, sent by its library.
 *
 * @stability unstable
 * @category catalog
 * @since 0.0.0
 */
export const WEB_EVENTS = [
  // Landing and auth
  Schema.TaggedStruct("landing_cta_clicked", {
    cta: Schema.Literals(["open_app", "get_started", "how_it_works"]),
    section: Schema.String
  }),
  /** One of bluechip's own links elsewhere followed (GitHub, Telegram), by where it was. */
  Schema.TaggedStruct("social_link_clicked", {
    site: Schema.Literals(["github", "telegram", "x", "email"]),
    section: Schema.String
  }),
  /** A logo file saved from the brand page, by its file (`bluechip-mark.svg`). */
  Schema.TaggedStruct("brand_file_downloaded", { file: Schema.String }),
  Schema.TaggedStruct("signup_started", {}),
  // Plans: the public pricing page looked at (the plan page is `plan_viewed`), a purchase begun before Face ID.
  Schema.TaggedStruct("pricing_viewed", { from: Schema.String }),
  Schema.TaggedStruct("checkout_started", {
    plan: Schema.Literals(["plus", "pro"]),
    period: Schema.Literals(["month", "year"])
  }),
  Schema.TaggedStruct("passkey_prompt_failed", {
    step: Schema.Literals(["create", "get"]),
    reason: Schema.Literals(["cancelled", "not_allowed", "timeout", "unsupported"])
  }),
  /**
   * No answer came after Face ID signed (the connection dropped, an answer that couldn't be read), so whether it was
   * sent isn't known yet: the server's own events say what happened. By what was being confirmed.
   */
  Schema.TaggedStruct("confirm_outcome_unknown", {
    flow: Schema.Literals(["trade", "approval", "withdrawal"])
  }),
  /**
   * A passkey made on the device for an owner change that didn't go, so it signs for nothing: `signalled` when the
   * browser was asked to forget it (`PublicKeyCredential.signalUnknownCredential`); either way the person is told it
   * can be deleted.
   */
  Schema.TaggedStruct("passkey_left_behind", {
    step: Schema.Literals(["add_passkey", "recovery_key"]),
    signalled: Schema.Boolean
  }),

  // Onboarding and funding
  Schema.TaggedStruct("welcome_step_viewed", { step: Schema.String }),
  Schema.TaggedStruct("welcome_completed", { skipped_steps: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("add_cash_opened", { entry: Schema.Literals(["home", "buy_box", "settings", "welcome"]) }),
  Schema.TaggedStruct("deposit_address_copied", {}),

  // Market and trading
  Schema.TaggedStruct("stock_viewed", {
    symbol: Schema.String,
    from: Schema.Literals(["home", "list", "search", "agent"])
  }),
  Schema.TaggedStruct("trade_review_opened", { symbol: Schema.String, side: Side, entry: Schema.String }),

  // Agents, approvals, automations
  Schema.TaggedStruct("agent_flow_started", { template: Schema.String, entry: Schema.String }),
  Schema.TaggedStruct("agent_step_completed", { step: Schema.String, template: Schema.String }),
  Schema.TaggedStruct("approval_opened", {
    entry: Schema.Literals(["bell", "push", "telegram_link", "agent_page"])
  }),
  Schema.TaggedStruct("automation_editor_opened", { entry: Schema.String, starter: Schema.NullOr(Schema.String) }),

  // Assistant and notifications
  Schema.TaggedStruct("assistant_opened", { entry: Schema.Literals(["sidebar", "agent_page", "home_ask"]) }),
  Schema.TaggedStruct("notification_opened", {
    kind: Schema.String,
    from: Schema.Literals(["bell", "push_click", "telegram_link"])
  }),

  // Plan, settings, errors, help
  /** The plan page, by the page before it (its route, `direct` when none). */
  Schema.TaggedStruct("plan_viewed", { from: Schema.String }),
  Schema.TaggedStruct("settings_changed", {
    setting: Schema.Literals(["time_zone", "quiet_hours", "notification_rule", "assistant_model"])
  }),
  Schema.TaggedStruct("api_error", { endpoint_group: Schema.String, error: Schema.String }),
  Schema.TaggedStruct("help_article_viewed", { slug: Schema.String })
] as const

/**
 * An event the web app sends.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const WebEvent = Schema.Union(WEB_EVENTS)

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type WebEvent = typeof WebEvent.Type
