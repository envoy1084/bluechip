// Every panel action, for the store to play saved ones again.
import type { ActionDef } from "../store.ts"
import { ACCOUNT_ACTIONS } from "./actions/account.ts"
import { ADMIN_ACTIONS } from "./actions/admin.ts"
import { AGENTS_ACTIONS } from "./actions/agents.ts"
import { ASSISTANT_ACTIONS } from "./actions/assistant.ts"
import { BILLING_ACTIONS } from "./actions/billing.ts"
import { MARKET_ACTIONS } from "./actions/market.ts"
import { NAMES_ACTIONS } from "./actions/names.ts"
import { PLAN_ACTIONS } from "./actions/plan.ts"

export const ACTIONS: ReadonlyArray<ActionDef> = [
  ...ACCOUNT_ACTIONS,
  ...MARKET_ACTIONS,
  ...AGENTS_ACTIONS,
  ...NAMES_ACTIONS,
  ...ASSISTANT_ACTIONS,
  ...PLAN_ACTIONS,
  ...BILLING_ACTIONS,
  ...ADMIN_ACTIONS
]
