import { Logo } from "@bluechip/ui/bluechip/logo"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { SweepProvider } from "@bluechip/ui/motion/sweep"
import { createRootRoute, Link, Outlet } from "@tanstack/react-router"
import { useState } from "react"
import { anchorOf, KIT } from "../kit/registry.ts"

export const Route = createRootRoute({ component: KitLayout })

// The kit of bluechip's web app: every `@bluechip/ui` piece as the web app uses it, grouped by where it lives.
function KitLayout() {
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

  return (
    <div className="grid min-h-dvh md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-r border-ink/5 bg-g-50 px-3 py-5 md:flex">
        <Link to="/" className="flex items-center justify-between px-2">
          <Logo />
          <span className="rounded-full bg-g-100 px-[7px] py-0.5 text-[11.5px] font-semibold text-g-500">Kit</span>
        </Link>
        <Input
          size="sm"
          type="search"
          placeholder="Find a component"
          aria-label="Find a component"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {needle === "" ?
          (
            <nav className="grid gap-4" aria-label="Kit pages">
              {KIT.map((group) => (
                <div key={group.label} className="grid gap-px">
                  <span className="px-2.5 pb-1 text-caption font-semibold tracking-wide text-g-500 uppercase">
                    {group.label}
                  </span>
                  {group.pages.map((page) => (
                    <Link
                      key={page.to}
                      to={page.to}
                      activeOptions={{ exact: true }}
                      className="flex items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-body-sm font-medium text-g-600 hover:bg-g-100 hover:text-ink data-[status=active]:bg-white data-[status=active]:text-ink data-[status=active]:shadow-e1"
                    >
                      <Icon name={page.icon} size={16} />
                      {page.label}
                    </Link>
                  ))}
                </div>
              ))}
            </nav>
          ) :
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
