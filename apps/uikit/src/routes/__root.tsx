import { Logo } from "@bluechip/ui/bluechip/logo"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@bluechip/ui/components/dropdown-menu"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { SweepProvider } from "@bluechip/ui/motion/sweep"
import { createRootRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router"
import { useState } from "react"
import { anchorOf, KIT } from "../kit/registry.ts"

export const Route = createRootRoute({ component: KitLayout })

// The kit of the web app: a top bar with each group's pages and a search, and the page's own sections below.
function KitLayout() {
  const path = useRouterState({ select: (state) => state.location.pathname })
  const navigate = useNavigate()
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
    ).slice(0, 10)

  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-ink/5 bg-white/90 px-4 backdrop-blur md:px-6">
        <Link to="/" className="mr-2 flex shrink-0 items-center gap-2" aria-label="Kit home">
          <Logo />
        </Link>
        <nav aria-label="Kit" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto [scrollbar-width:none]">
          {KIT.map((group) => {
            const here = group.pages.some((page) => page.to === path)
            return (
              <DropdownMenu key={group.label}>
                <DropdownMenuTrigger
                  className={`flex shrink-0 items-center gap-1 rounded-sm px-2.5 py-1.5 text-body-sm font-medium hover:bg-g-100 ${
                    here ? "text-ink" : "text-g-600"
                  }`}
                >
                  {group.label}
                  <Icon name="chevron-down" size={14} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {group.pages.map((page) => (
                    <DropdownMenuItem
                      key={page.to}
                      onClick={() => void navigate({ to: page.to })}
                    >
                      <Icon name={page.icon} size={16} />
                      {page.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          })}
        </nav>
        <div className="relative w-56 shrink-0">
          <Input
            size="sm"
            type="search"
            placeholder="Find a component"
            aria-label="Find a component"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {needle === "" ?
            null :
            (
              <div className="absolute top-full right-0 mt-1 grid w-72 gap-px rounded-lg bg-white p-1 shadow-e3">
                {found.length === 0
                  ? <p className="px-2.5 py-1.5 text-body-sm text-g-500">Nothing by that name.</p>
                  : null}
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
              </div>
            )}
        </div>
      </header>
      <main className="min-w-0">
        <SweepProvider>
          <Outlet />
        </SweepProvider>
      </main>
    </div>
  )
}
