import { Icon } from "@bluechip/ui/icons/icon"
import { Link } from "@tanstack/react-router"
import { KitPage } from "../../kit/Page.tsx"
import { KIT } from "../../kit/registry.ts"

// Every surface opens with its screens, whole, as the web app lays them out: this page lists them.
export function ScreensPage() {
  const surfaces = KIT.filter((group) => ["Money", "Agents", "Account"].includes(group.label))
  return (
    <KitPage
      title="Screens"
      intro="Each surface page opens with its screens as the web app lays them out, at full size, before its components one by one."
    >
      <div className="grid gap-8">
        {surfaces.map((group) => (
          <div key={group.label} className="grid gap-3">
            <h2 className="text-label font-semibold text-g-500">{group.label}</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {group.pages.map((page) => (
                <Link
                  key={page.to}
                  to={page.to}
                  hash="screen"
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
