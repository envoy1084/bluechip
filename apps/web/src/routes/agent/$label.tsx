import { createFileRoute, notFound } from "@tanstack/react-router"
import { AgentProfileScreen } from "../../features/agentProfile/screens/AgentProfileScreen.tsx"
import { pageHead } from "../../lib/seo/head.ts"

// An agent's label under bchip.eth: two or more labels (the agent's, then its account's handle, which may hold emoji),
// with no spaces or slashes; the server normalises and finds it, or answers not found.
const LABEL = /^[^\s./]{1,63}(\.[^\s./]{1,63})+$/u

// Public, like help and legal, but never indexed or prerendered: it's read from the chain when it's opened.
export const Route = createFileRoute("/agent/$label")({
  ssr: false,
  params: {
    parse: ({ label }) => {
      if (!LABEL.test(label)) throw notFound()
      return { label }
    }
  },
  head: ({ params }) => pageHead({ title: `${params.label}.bchip.eth` }),
  component: AgentProfileRoute
})

function AgentProfileRoute() {
  return <AgentProfileScreen label={Route.useParams().label} />
}
