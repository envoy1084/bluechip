import { TabsLink, TabsNav } from "@bluechip/ui/components/tabs"
import { describe, expect, it } from "@effect/vitest"
import { render } from "vitest-browser-react"

describe("TabsNav", () => {
  it("a narrow bar scrolls the current page's tab into sight", async () => {
    const screen = await render(
      <div style={{ width: 200 }}>
        <TabsNav aria-label="Pages">
          {["Overview", "Automations", "Journal", "Results", "Usage", "History"].map((label) => (
            <TabsLink key={label} href={`#${label}`} {...(label === "History" ? { "aria-current": "page" } : {})}>
              {label}
            </TabsLink>
          ))}
        </TabsNav>
      </div>
    )

    const bar = screen.getByRole("navigation", { name: "Pages" }).element().getBoundingClientRect()
    const current = screen.getByRole("link", { name: "History" }).element().getBoundingClientRect()
    expect(current.right <= bar.right && current.left >= bar.left).toBe(true)
  })
})
