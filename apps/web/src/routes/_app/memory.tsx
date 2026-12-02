import { createFileRoute, redirect } from "@tanstack/react-router"

// Memory moved under Settings: links from before (old chats, bookmarks) still land on it.
export const Route = createFileRoute("/_app/memory")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/memories", replace: true })
  }
})
