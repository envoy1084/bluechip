// The panel's Go to tab: every page of the app, signing you in or out (or the admin console) first when the page needs
// it, with the state each is best reviewed in.
import { Icon } from "@bluechip/ui/icons/icon"
import { useEffect, useState } from "react"
import type { PreviewStore } from "../../store.ts"
import { usePreview } from "../controls.tsx"
import { pageGroups, type PageLink, type PageSession } from "../pages.ts"

interface Router {
  readonly navigate: (options: { readonly href: string }) => Promise<void>
}

// TanStack Router keeps its instance on `window` in the browser; navigating through it keeps what the mock API changed
// since the tab opened, which a reload would drop. A full load stays the fallback.
const navigate = (href: string): Promise<void> => {
  const router = (window as { __TSR_ROUTER__?: Router }).__TSR_ROUTER__
  if (router !== undefined) return router.navigate({ href })
  window.location.assign(href)
  return Promise.resolve()
}

const SESSION_NOTES: Readonly<Record<Exclude<PageSession, "any">, string>> = {
  user: "",
  signedOut: "signs you out",
  admin: "signs in to the console",
  adminSignedOut: "signs out of the console"
}

// Puts the tab in the session the page needs. The app's session follows the live stream's reconnect; the console reads
// its own once per load, so a change to it loads the page afresh.
const go = (store: PreviewStore, page: PageLink): Promise<void> => {
  const signedOut = store.settings.live === "signedOut"
  if (page.session === "user" && signedOut) store.setLive("connected")
  if (page.session === "signedOut" && !signedOut) store.setLive("signedOut")

  const admin = page.session === "admin" && store.settings.admin === "signedOut" ?
    "admin" :
    page.session === "adminSignedOut" && store.settings.admin !== "signedOut" ?
    "signedOut" :
    null
  if (admin === null) return navigate(page.path)
  store.setAdmin(admin)
  window.location.assign(page.path)
  return Promise.resolve()
}

function PageRow({ page, current, onGo }: Readonly<{ page: PageLink; current: boolean; onGo: () => void }>) {
  const store = usePreview()
  const note = page.session === "any" ? "" : SESSION_NOTES[page.session]

  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      onClick={() => {
        void go(store, page).then(onGo)
      }}
      className={`group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors ${
        current ? "bg-blue-50" : "hover:bg-g-50"
      }`}
    >
      <span className={`truncate text-[12.5px] font-medium ${current ? "text-blue" : "text-ink"}`}>{page.label}</span>
      <Icon name="arrow-right" size={13} className="text-g-400 group-hover:text-ink" />
      {page.hint === undefined && note === "" ?
        null :
        (
          <span className="col-span-2 text-[11.5px] leading-snug text-g-500">
            {[note === "" ? null : `Going there ${note}.`, page.hint].filter((each) => each != null).join(" ")}
          </span>
        )}
    </button>
  )
}

export function PagesSection() {
  const store = usePreview()
  const [here, setHere] = useState(window.location.pathname)
  const look = () => setHere(window.location.pathname)

  useEffect(() => {
    const moved = () => setHere(window.location.pathname)
    window.addEventListener("popstate", moved)
    return () => window.removeEventListener("popstate", moved)
  }, [])

  return (
    <>
      {pageGroups(store.world).map((group) => (
        <section key={group.title} className="grid gap-1 border-b border-g-100 px-3 py-3 last:border-b-0">
          <h3 className="px-1 pb-1 text-[12px] font-semibold tracking-[0.04em] text-g-500 uppercase">{group.title}</h3>
          {group.pages.map((page) => (
            <PageRow key={page.label} page={page} current={page.path.split("?")[0] === here} onGo={look} />
          ))}
        </section>
      ))}
    </>
  )
}
