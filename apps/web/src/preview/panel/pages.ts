// Every page of the web app, for the panel's Go to tab: where it is, who must be signed in to see it, and the state it's
// best reviewed in. Pages of one record (an agent, an automation, a named agent) take the world's first.
import { previewId } from "../world/ids.ts"
import type { World } from "../world/World.ts"

/**
 * Who the page needs: you signed in, you signed out (the public and sign-up pages send a signed-in visitor home), an
 * admin signed in to the console, or nobody in the console (its sign-in page).
 */
export type PageSession = "user" | "signedOut" | "admin" | "adminSignedOut" | "any"

export interface PageLink {
  readonly label: string
  readonly path: string
  readonly session: PageSession
  /** The state it's best seen in, and where in the panel that's set. */
  readonly hint?: string
}

export interface PageGroup {
  readonly title: string
  readonly pages: ReadonlyArray<PageLink>
}

// A made-up id no record has, for each page's "not found".
const NOBODY = 99_999

/** The web app's pages, the record pages filled from `world`. */
export const pageGroups = (world: World): ReadonlyArray<PageGroup> => {
  const agent = world.agents.agents.find((record) => record.status !== "removed")
  const automation = world.agents.automations.find((record) => record.automation.status !== "deleted")
  const label = [...world.names.agentLabels.values()][0]

  const agentPages: ReadonlyArray<PageLink> = agent === undefined ?
    [] :
    [
      { label: `${agent.name}: overview`, path: `/agents/${agent.id}`, session: "user" },
      { label: "Its journal", path: `/agents/${agent.id}/journal`, session: "user" },
      { label: "Its results", path: `/agents/${agent.id}/results`, session: "user" },
      {
        label: "Its identity (name, profile, directory)",
        path: `/agents/${agent.id}/identity`,
        session: "user",
        hint: "Names tab."
      },
      {
        label: "Its usage",
        path: `/agents/${agent.id}/usage`,
        session: "user",
        hint: "Agents tab: usage and the session's end."
      },
      { label: "Its rule changes", path: `/agents/${agent.id}/history`, session: "user" },
      { label: "Its automations", path: `/agents/${agent.id}/automations`, session: "user" },
      {
        label: "Change its rules",
        path: `/agents/${agent.id}/edit`,
        session: "user",
        hint: "Removing or expired agents show why they can't change."
      }
    ]

  return [
    {
      title: "Your money",
      pages: [
        {
          label: "Home",
          path: "/home",
          session: "user",
          hint: "New person: getting started. Typical: what needs you."
        },
        { label: "Portfolio", path: "/portfolio", session: "user", hint: "Money tab: cash and holdings." },
        { label: "Stocks", path: "/stocks", session: "user", hint: "Money tab: the session and prices." },
        {
          label: "A stock, to trade",
          path: "/stocks/NVDA",
          session: "user",
          hint: "Money tab: trades you sign; Plan tab: switches."
        },
        { label: "A stock that doesn't exist", path: "/stocks/NOPE", session: "user" },
        { label: "Activity", path: "/activity", session: "user" },
        { label: "Approvals", path: "/approvals", session: "user", hint: "Money tab: approvals." }
      ]
    },
    {
      title: "Agents and automations",
      pages: [
        { label: "Agents", path: "/agents", session: "user", hint: "New person: none yet." },
        { label: "New agent", path: "/agents/new", session: "user" },
        ...agentPages,
        { label: "An agent that doesn't exist", path: `/agents/${previewId("agent", NOBODY)}`, session: "user" },
        { label: "Automations", path: "/automations", session: "user" },
        { label: "New automation", path: "/automations/new", session: "user" },
        ...(automation === undefined ?
          [] :
          [{
            label: `Automation: ${automation.automation.name}`,
            path: `/automations/${automation.automation.id}`,
            session: "user" as const,
            hint: "Agents tab: its state and a run."
          }]),
        {
          label: "An automation that doesn't exist",
          path: `/automations/${previewId("automation", NOBODY)}`,
          session: "user"
        }
      ]
    },
    {
      title: "Assistant",
      pages: [
        { label: "A new chat", path: "/chat", session: "user", hint: "Chat tab: showcase chats and cards." },
        { label: "Memory", path: "/memory", session: "user", hint: "Chat tab: memory." }
      ]
    },
    {
      title: "Settings",
      pages: [
        { label: "Settings", path: "/settings", session: "user", hint: "Agents tab: sessions bluechip didn't make." },
        {
          label: "Your name (Settings)",
          path: "/settings",
          session: "user",
          hint: "The person button beside your address."
        },
        { label: "Plan and billing", path: "/settings/plan", session: "user", hint: "Plan tab." },
        { label: "Security", path: "/settings/security", session: "user", hint: "Security tab." },
        { label: "Notifications", path: "/settings/notifications", session: "user" },
        { label: "Memories", path: "/settings/memories", session: "user" },
        { label: "Audit log", path: "/settings/audit", session: "user" },
        { label: "Exports", path: "/settings/exports", session: "user", hint: "Plan tab: exports." }
      ]
    },
    {
      title: "Signing up",
      pages: [
        {
          label: "Welcome: create an account or sign in",
          path: "/welcome",
          session: "signedOut",
          hint: "Network tab: Face ID cancelled or failing."
        },
        { label: "Where you live", path: "/welcome/eligibility", session: "user" },
        {
          label: "Pick your name (the field shows with no name: Names tab, None)",
          path: "/welcome/name",
          session: "user"
        },
        { label: "Add cash", path: "/welcome/deposit", session: "user" },
        {
          label: "Recover your account",
          path: "/recover",
          session: "signedOut",
          hint: "Security tab: recovery waiting, due or made."
        }
      ]
    },
    {
      title: "Public pages",
      pages: [
        { label: "Landing", path: "/", session: "signedOut" },
        { label: "Pricing", path: "/pricing", session: "any" },
        { label: "Help", path: "/help", session: "any" },
        { label: "A help article", path: "/help/getting-started", session: "any" },
        { label: "A help article that doesn't exist", path: "/help/nothing-here", session: "any" },
        ...(label === undefined ?
          [] :
          [{ label: `A public agent: ${label}`, path: `/agent/${label}`, session: "any" as const }]),
        ...(world.names.mine === null ?
          [] :
          [{
            label: `Your public profile: /u/${world.names.mine.handle} (Names tab turns it on)`,
            path: `/u/${world.names.mine.handle}`,
            session: "any" as const
          }]),
        { label: "A profile that isn't public", path: "/u/nobody", session: "any" },
        { label: "Terms", path: "/legal/terms", session: "any" },
        { label: "Privacy", path: "/legal/privacy", session: "any" },
        { label: "Risk disclosure", path: "/legal/risk", session: "any" },
        { label: "Brand", path: "/brand", session: "any" }
      ]
    },
    {
      title: "Admin console",
      pages: [
        { label: "Users", path: "/admin/users", session: "admin", hint: "Admin tab: admin or support." },
        { label: "The preview's user", path: `/admin/users/${world.cast.userId}`, session: "admin" },
        { label: "Switches", path: "/admin/switches", session: "admin" },
        { label: "Feedback", path: "/admin/feedback", session: "admin", hint: "Admin tab: an empty inbox." },
        { label: "Sign in", path: "/admin/signin", session: "adminSignedOut", hint: "Admin tab: passkey refused." },
        { label: "An invite", path: "/admin/enroll?code=preview", session: "adminSignedOut" },
        { label: "A link with no invite", path: "/admin/enroll", session: "adminSignedOut" }
      ]
    },
    {
      title: "Developer pages",
      pages: [
        { label: "Chain", path: "/dev/chain", session: "user" },
        { label: "Connection", path: "/dev/connection", session: "user" }
      ]
    }
  ]
}
