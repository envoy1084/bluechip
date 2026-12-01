# @bluechip/domain

What the server and the web app agree on, and the decisions that need no IO. Depends only on `effect`; private, kept in
a publishable shape.

| Folder or module                   | Holds                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `Api.ts`, `api/`                   | `BluechipApi`, the HTTP contract (Effect `HttpApi`), one group per `api/*Api.ts`         |
| `Ids.ts`, `Errors.ts`, `Events.ts` | Typed ids, tagged errors, live events                                                    |
| `policies/`                        | The rules' catalog: each rule's config schema, fields, checks, words, templates, presets |
| `intents/`                         | Intents, their decisions and `WaitReason`s, batches and waves, refusal kinds             |
| `trading/`                         | Routes and how one is chosen (`Route.ts`)                                                |
| `automations/`                     | Triggers, conditions and actions, and how a run is planned                               |
| `plans/`                           | Plans, entitlements, meters and switches                                                 |
| `gas/`                             | Who pays gas, and its costs                                                              |
| `ledger/`, `performance/`          | Lots (FIFO replay) and results                                                           |
| `events/`, `notifications/`        | The event log's catalog, and notification kinds with their drafts                        |
| `analytics/`                       | PostHog's event catalogue, metrics' catalogue, the release tag (`RELEASE`)               |
| `assistant/`, `tools/`             | The assistant's prompt and tools                                                         |

Pure decisions (a calculation, a transition) live here as functions with domain names and are tested directly with
tables of examples (`test/unit/`). Copy shown to people says **rules**, never policies.

```sh
pnpm test packages/domain
```

How to add a rule, an automation trigger or a notification is in [AGENTS.md](../../AGENTS.md).
