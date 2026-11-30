import { Icon } from "@bluechip/ui/icons/icon"
import { createFileRoute, Link } from "@tanstack/react-router"
import { KitPage } from "../kit/Page.tsx"
import { KIT } from "../kit/registry.ts"

export const Route = createFileRoute("/")({ component: KitOverview })

function KitOverview() {
  return (
    <KitPage
      title="bluechip's kit"
      intro="Every piece of the web app, as the web app uses it: the brand, the foundations, the primitives, each surface's components in the screen they live in with their states, and the social images. The web app is the source of truth; this kit shows it."
    >
      <div className="grid gap-8">
        {KIT.map((group) => (
          <div key={group.label} className="grid gap-3">
            <h2 className="text-label font-semibold text-g-500">{group.label}</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {group.pages.map((page) => (
                <Link
                  key={page.to}
                  to={page.to}
                  className="flex items-center gap-3 rounded-lg bg-white p-4 shadow-[inset_0_0_0_1px_var(--color-g-200)] hover:shadow-e1"
                >
                  <Icon name={page.icon} size={18} />
                  <span className="text-body-sm font-medium">{page.label}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </KitPage>
  )
}
