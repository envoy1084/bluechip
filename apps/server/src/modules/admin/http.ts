import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentAdmin } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Switches } from "../../platform/switches/Switches.ts"
import { SupportAccess } from "../audit/SupportAccess.ts"
import { FeedbackInbox } from "../feedback/FeedbackInbox.ts"
import { AccountProfiles } from "../names/AccountProfiles.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { AdminActions } from "./AdminActions.ts"
import { AdminUsers } from "./AdminUsers.ts"

// Admins' and support's routes, behind the admin cookie: finding users, reading their usage and reading feedback is
// open to both;
// changes need a reason and the `admin` role; reading a user's audit trail is recorded on it, in the reader's role.
export const AdminHandlers = HttpApiBuilder.group(
  BluechipApi,
  "admin",
  Effect.fn(function*(handlers) {
    const actions = yield* AdminActions
    const entitlements = yield* Entitlements
    const switches = yield* Switches
    const support = yield* SupportAccess
    const directory = yield* AdminUsers
    const inbox = yield* FeedbackInbox
    const profiles = yield* AccountProfiles

    return handlers.handleAll({
      users: ({ query }) => directory.search({ q: query.q, size: query.pageSize ?? 25, before: query.pageToken }),
      usage: ({ params }) => entitlements.usage(params.id),
      setOverride: ({ params, payload }) => CurrentAdmin.use((admin) => actions.setOverride(admin, params.id, payload)),
      removeOverride: ({ params, payload }) =>
        CurrentAdmin.use((admin) => actions.removeOverride(admin, params.id, payload.reason)),
      assignPlan: ({ params, payload }) =>
        CurrentAdmin.use((admin) => actions.assignPlan(admin, params.id, payload.plan, payload.reason, payload.until)),
      moderateName: ({ params, payload }) =>
        CurrentAdmin.use((admin) => profiles.moderate(admin, params.id, payload.remove, payload.reason)),
      switches: () => switches.all,
      setSwitch: ({ params, payload }) => CurrentAdmin.use((admin) => actions.setSwitch(admin, params.name, payload)),
      audit: ({ params, query }) =>
        CurrentAdmin.use((admin) =>
          support.open(admin, params.id, query.reason).pipe(
            Effect.map(({ audit }) => ({ items: audit.items, nextPageToken: audit.nextPageToken }))
          )
        ),
      feedback: ({ query }) =>
        inbox.list({
          status: query.status,
          source: query.source,
          size: query.pageSize ?? 25,
          before: query.pageToken
        }),
      setFeedbackStatus: ({ params, payload }) =>
        CurrentAdmin.use((admin) => inbox.setStatus(admin, params.id, payload.status))
    })
  })
)
