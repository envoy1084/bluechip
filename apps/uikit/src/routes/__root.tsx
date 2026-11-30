import { Logo, LogoMark } from "@bluechip/ui/bluechip/logo"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { SweepProvider } from "@bluechip/ui/motion/sweep"
import { createRootRoute, Link, Outlet } from "@tanstack/react-router"
import { useState } from "react"
import { anchorOf, KIT } from "../kit/registry.ts"

export const Route = createRootRoute({ component: KitLayout })

// Whether the sidebar was left collapsed, kept in this browser.
const COLLAPSED = "bluechip.kit.sidebar"

const remembered = () => {
  try {
    return localStorage.getItem(COLLAPSED) === "1"
  } catch {
    return false
  }
}

// The kit of the web app: a sidebar of every page (collapsible to its icons) with a search, and each page's sections.
function KitLayout() {
  const [collapsed, setCollapsed] = useState(remembered)
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const found = needle === "" ?
    [] :
    KIT.flatMap((group) =>
      group.pages.flatMap((page) =>
        [page.label, ...page.components]
          .filter((name) => name.toLowerCase().includes(needle))
          .map((name) => ({ page, name, hash: name === page.label ? undefined : anchorOf(name) }))
      )
    ).slice(0, 12)

  const toggle = () => {
    setCollapsed((was) => {
      try {
        localStorage.setItem(COLLAPSED, was ? "0" : "1")
      } catch {
        // A private window keeps no setting: the sidebar opens next time.
      }
      return !was
    })
  }

  return (
    <div
      className={cn(
        "grid min-h-dvh",
        collapsed ? "md:grid-cols-[60px_minmax(0,1fr)]" : "md:grid-cols-[240px_minmax(0,1fr)]"
      )}
    >
      <aside className="sticky top-0 hidden h-dvh flex-col gap-3 overflow-y-auto border-r border-ink/5 bg-g-50 px-2.5 py-4 md:flex">
        <div className={cn("flex items-center", collapsed ? "flex-col gap-3" : "justify-between px-1.5")}>
          <Link to="/" aria-label="Kit home">{collapsed ? <LogoMark /> : <Logo />}</Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Open the sidebar" : "Collapse the sidebar"}
            aria-expanded={!collapsed}
            className="grid size-7 place-items-center rounded-sm text-g-500 hover:bg-g-100 hover:text-ink"
          >
            <Icon name="sidebar" size={16} />
          </button>
        </div>
        {collapsed ? null : (
          <Input
            size="sm"
            type="search"
            placeholder="Find a component"
            aria-label="Find a component"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
        {needle !== "" && !collapsed ?
          (
            <nav className="grid gap-px" aria-label="Components found">
              {found.length === 0 ? <p className="px-2.5 text-body-sm text-g-500">Nothing by that name.</p> : null}
              {found.map(({ hash, name, page }) => (
                <Link
                  key={`${page.to}#${name}`}
                  to={page.to}
                  {...(hash === undefined ? {} : { hash })}
                  onClick={() => setQuery("")}
                  className="grid rounded-sm px-2.5 py-1.5 text-body-sm hover:bg-g-100"
                >
                  <span className="font-medium text-ink">{name}</span>
                  <span className="text-caption text-g-500">{page.label}</span>
                </Link>
              ))}
            </nav>
          ) :
          (
            <nav className="grid gap-3" aria-label="Kit pages">
              {KIT.map((group) => (
                <div key={group.label} className="grid gap-px">
                  {collapsed ?
                    <hr className="mx-2 border-ink/6" /> :
                    (
                      <span className="px-2.5 pb-0.5 text-caption font-semibold tracking-wide text-g-500 uppercase">
                        {group.label}
                      </span>
                    )}
                  {group.pages.map((page) => (
                    <Link
                      key={page.to}
                      to={page.to}
                      activeOptions={{ exact: true }}
                      title={collapsed ? page.label : undefined}
                      aria-label={collapsed ? page.label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-sm py-1.5 text-body-sm font-medium text-g-600 hover:bg-g-100 hover:text-ink data-[status=active]:bg-white data-[status=active]:text-ink data-[status=active]:shadow-e1",
                        collapsed ? "justify-center px-0" : "px-2.5"
                      )}
                    >
                      <Icon name={page.icon} size={16} />
                      {collapsed ? null : page.label}
                    </Link>
                  ))}
                </div>
              ))}
            </nav>
          )}
      </aside>
      <main className="min-w-0">
        <SweepProvider>
          <Outlet />
        </SweepProvider>
      </main>
    </div>
  )
}
