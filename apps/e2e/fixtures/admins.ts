// bluechip's admins, added the way the server's host adds them (`src/bin/admin.ts add`, `invite`, `session`, as the
// suite's `POST /e2e/admins`), and their console's API for what a test arranges without the console.
import type { APIRequestContext } from "@playwright/test"
import { expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { urls } from "../stack/Stack.ts"
import { apiHeaders } from "./users.ts"

export interface Admin {
  readonly id: string
  /** The one-time enrollment code its invite link carries (`/admin/enroll?code=…`). */
  readonly code: string
  /** Sets an entitlement of `userId`'s plan (`agents.max`, `automations.runsPerDay`…) with a reason. */
  readonly setOverride: (userId: string, key: string, value: number | boolean | string) => Promise<void>
  /** Turns a part of bluechip on or off for everyone (`trading` for `stocks` only, when given). */
  readonly setSwitch: (
    name: string,
    on: boolean,
    options?: { readonly stocks?: ReadonlyArray<string> }
  ) => Promise<void>
}

/** Adds an admin (or support) and opens a session for it, as the server's host does. */
export const addAdmin = async (request: APIRequestContext, role: "admin" | "support"): Promise<Admin> => {
  const response = await request.post(`${urls.server}/e2e/admins`, { data: { name: `Ada ${role}`, role } })
  expect(response.status(), "POST /e2e/admins").toBe(200)
  const { code, id, token } = await response.json() as {
    readonly id: string
    readonly code: string
    readonly token: string
  }
  const headers = { ...apiHeaders, cookie: `bluechip_admin=${token}` }

  return {
    id,
    code,
    setOverride: async (userId, key, value) => {
      const answer = await request.post(`${urls.server}/api/admin/users/${userId}/overrides`, {
        headers,
        data: { requestId: randomUUID(), key, value, until: null, reason: "Set by the browser suite" }
      })
      expect(answer.status(), "POST /api/admin/users/:id/overrides").toBe(200)
    },
    setSwitch: async (name, on, options = {}) => {
      const answer = await request.post(`${urls.server}/api/admin/switches/${name}`, {
        headers,
        data: { requestId: randomUUID(), on, stocks: options.stocks ?? [], reason: "Set by the browser suite" }
      })
      expect(answer.status(), "POST /api/admin/switches/:name").toBe(200)
    }
  }
}
