import { createFileRoute, notFound } from "@tanstack/react-router"
import { accountProfileAtom } from "../../atoms/names.ts"
import { AccountProfileScreen } from "../../features/accountProfile/screens/AccountProfileScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageHead } from "../../lib/seo/head.ts"

// One label, as a handle under bchip.eth may be (emoji too): no dots, spaces or slashes.
const HANDLE = /^[^\s./]{1,63}$/u

// Public, read from the name and the chain when it's opened, so never prerendered and never indexed: a person's
// profile is theirs to share, not search engines' to list. Link previews come from the server (`/share/u/<handle>`).
export const Route = createFileRoute("/u/$handle")({
  ssr: false,
  params: {
    parse: ({ handle }) => {
      if (!HANDLE.test(handle)) throw notFound()
      return { handle }
    }
  },
  loader: ({ params }) => preload([accountProfileAtom(params.handle)]),
  head: ({ params }) => pageHead({ title: `${params.handle}.bchip.eth` }),
  component: AccountProfileRoute
})

function AccountProfileRoute() {
  return <AccountProfileScreen handle={Route.useParams().handle} />
}
