import { createFileRoute, notFound } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { agentProfileAtom } from "../../atoms/names.ts"
import { AgentProfileScreen } from "../../features/agentProfile/screens/AgentProfileScreen.tsx"
import { isAgentLabel } from "../../lib/agentLabel.ts"
import { browserRegistry, preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

// Public, like help and legal, read from the chain when it's opened, so never prerendered. A public agent's page may be
// indexed, its card drawn from its header art; a private one's is `noindex`, like the signed-in app.
export const Route = createFileRoute("/agent/$label")({
  ssr: false,
  params: {
    parse: ({ label }) => {
      if (!isAgentLabel(label)) throw notFound()
      return { label }
    }
  },
  loader: async ({ params }) => {
    await preload([agentProfileAtom(params.label)])
    const profile = browserRegistry.get(agentProfileAtom(params.label))
    return AsyncResult.isSuccess(profile) && profile.value.public ? { header: profile.value.header } : null
  },
  head: ({ params, loaderData }) => {
    const title = `${params.label}.bchip.eth`
    if (loaderData == null) return pageHead({ title })

    const head = pageHead({
      title,
      description:
        "An agent on bluechip, trading within rules Base enforces. Its rules are public and checked on chain.",
      path: `/agent/${params.label}`
    })
    return {
      ...head,
      meta: [
        ...head.meta,
        { property: "og:image", content: loaderData.header },
        { name: "twitter:image", content: loaderData.header }
      ]
    }
  },
  component: AgentProfileRoute
})

function AgentProfileRoute() {
  return <AgentProfileScreen label={Route.useParams().label} />
}
