// Every table, for drizzle-kit and the relations builder. The one module of platform/ that imports modules/.
export { accounts, passkeys, users } from "../../modules/accounts/tables.ts"
export { activityItems } from "../../modules/activity/tables.ts"
export { adminInvites, adminPasskeys, admins, adminSessions } from "../../modules/admin/tables.ts"
export { agents, agentSessions, foreignSessions, sessionKeys } from "../../modules/agents/tables.ts"
export { assistantCards, conversations, messages, usageBudgets } from "../../modules/assistant/tables.ts"
export { auditHeads } from "../../modules/audit/tables.ts"
export { authChallenges, sessions } from "../../modules/auth/tables.ts"
export {
  automationRuns,
  automations,
  automationState,
  judgments,
  newsItems,
  portfolioDue
} from "../../modules/automations/tables.ts"
export { billingPayments } from "../../modules/billing/tables.ts"
export { chainWatchCursors } from "../../modules/chainwatch/tables.ts"
export { channelLinkCodes, channelLinks } from "../../modules/channels/tables.ts"
export { exports } from "../../modules/exports/tables.ts"
export { faucetGrants } from "../../modules/faucet/tables.ts"
export { feedback } from "../../modules/feedback/tables.ts"
export { transfers } from "../../modules/funding/tables.ts"
export { gasDays, gasReservations, gasSettings } from "../../modules/gas/tables.ts"
export { intentRoutes, intents, reservations } from "../../modules/intents/tables.ts"
export { agentJournal } from "../../modules/journal/tables.ts"
export { chunks, documents } from "../../modules/knowledge/tables.ts"
export {
  ledgerAdjustments,
  lotClosings,
  lots,
  pnlDaily,
  reconciliationCursors,
  reconciliationDue
} from "../../modules/ledger/tables.ts"
export { conversationSummaries, memories, memoryUses, recallEntries } from "../../modules/memory/tables.ts"
export { erc8004Listings } from "../../modules/names/tables.ts"
export {
  notificationDeliveries,
  notificationRules,
  notifications,
  notificationSettings
} from "../../modules/notifications/tables.ts"
export { driftHistory } from "../../modules/performance/tables.ts"
export { entitlementOverrides, usageCounters, userPlans } from "../../modules/plans/tables.ts"
export { agentTemplates } from "../../modules/policies/tables.ts"
export { portfolioSnapshots } from "../../modules/portfolio/tables.ts"
export { pushSubscriptions } from "../../modules/push/tables.ts"
export { recoveryKeys, recoveryRequests } from "../../modules/recovery/tables.ts"
export { userOperations } from "../../modules/sending/tables.ts"
export { signingRequests } from "../../modules/signing/tables.ts"
export { trades } from "../../modules/trading/tables.ts"
export { jobRuns } from "../engine/tables.ts"
export { eventCursors } from "../eventlog/tables.ts"
export { switches } from "../switches/tables.ts"
