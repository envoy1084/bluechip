import { createFileRoute, redirect } from "@tanstack/react-router"

// The journal is part of the agent's history now: an old link to it lands there.
export const Route = createFileRoute("/_app/agents/$agentId/journal")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/agents/$agentId/history", params, replace: true })
  }
})
