import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@bluechip/ui/components/breadcrumb"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  paginationRange
} from "@bluechip/ui/components/pagination"
import { Tabs, TabsCount, TabsLink, TabsList, TabsNav, TabsPanel, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const AGENT_PAGES = ["Overview", "Automations", "Journal", "Results", "Usage", "History"]

export function TabsSection() {
  const [page, setPage] = useState("Overview")

  return (
    <KitSection
      name="Tabs"
      purpose="Switches between views of one thing. The segmented look picks a chart or a sort in place; TabsNav keeps the look for links, as an agent's pages."
      source="@bluechip/ui/components/tabs"
      usedIn={["agents", "intents", "portfolio", "stocks", "shared FilterTabs"]}
    >
      <InContext frame="page" className="grid gap-4 p-5">
        <b className="text-title-2 font-semibold">Tech picker</b>
        <TabsNav aria-label="Tech picker's pages">
          {AGENT_PAGES.map((label) => (
            <TabsLink
              key={label}
              href="#tabs"
              aria-current={label === page ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault()
                setPage(label)
              }}
            >
              {label}
            </TabsLink>
          ))}
        </TabsNav>
        <p className="text-body-sm text-g-600">{page} of Tech picker.</p>
      </InContext>
      <StateSwitch
        label="Variant"
        states={[
          {
            label: "Segmented",
            render: () => (
              <InContext>
                <section aria-label="Portfolio over time" className="grid gap-3 rounded-lg bg-white p-5 shadow-e2">
                  <Tabs variant="segmented" defaultValue="value">
                    <TabsList
                      aria-label="Chart"
                      className="w-fit [&_[role=tab]]:h-[26px] [&_[role=tab]]:px-3 [&_[role=tab]]:text-label-sm"
                    >
                      <TabsTab value="value">Value</TabsTab>
                      <TabsTab value="profit">Profit</TabsTab>
                    </TabsList>
                    <TabsPanel value="value" className="text-body-sm text-g-600">
                      Your portfolio's value, last 30 days.
                    </TabsPanel>
                    <TabsPanel value="profit" className="text-body-sm text-g-600">
                      What you made and lost, last 30 days.
                    </TabsPanel>
                  </Tabs>
                </section>
              </InContext>
            )
          },
          {
            label: "Underline, with counts",
            render: () => (
              <InContext>
                <Tabs defaultValue="all">
                  <TabsList aria-label="Filter by type">
                    <TabsTab value="all">All</TabsTab>
                    <TabsTab value="trades">
                      Trades<TabsCount>18</TabsCount>
                    </TabsTab>
                    <TabsTab value="cash">
                      Cash<TabsCount>3</TabsCount>
                    </TabsTab>
                    <TabsTab value="taxes" disabled>Taxes</TabsTab>
                  </TabsList>
                  <TabsPanel value="all" className="pt-3 text-body-sm text-g-600">Everything, newest first.</TabsPanel>
                  <TabsPanel value="trades" className="pt-3 text-body-sm text-g-600">18 trades this month.</TabsPanel>
                  <TabsPanel value="cash" className="pt-3 text-body-sm text-g-600">
                    3 deposits and withdrawals.
                  </TabsPanel>
                </Tabs>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Views of the same thing, one at a time. Separate pages with their own URL are TabsNav with the router's links."
        props={[
          ["variant", "segmented (a pill track) or the default underline."],
          ["TabsCount", "A number after the label."],
          ["TabsNav, TabsLink", "The same look as links; aria-current marks the page."]
        ]}
        copy={["One or two words per tab, nouns: Overview, Journal, Results."]}
      />
    </KitSection>
  )
}

export function BreadcrumbSection() {
  return (
    <KitSection
      name="Breadcrumb"
      purpose="Where you are and how you got there. Not used in the web app yet: its pages have a back link instead."
      source="@bluechip/ui/components/breadcrumb"
      usedIn={[]}
    >
      <InContext>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumb" aria-label="Home">
                <Icon name="home" size={14} />
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumb">Agents</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumb">Tech picker</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Change its limits</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </InContext>
      <UsageNote
        when="Pages three or more levels deep, like help articles. BreadcrumbEllipsis folds the middle steps into a menu when space is short."
        props={[["BreadcrumbPage", "The page you're on, not a link."]]}
      />
    </KitSection>
  )
}

export function PaginationSection() {
  const total = 12
  const [page, setPage] = useState(3)

  return (
    <KitSection
      name="Pagination"
      purpose="Moves through a long list a page at a time. Not used in the web app yet: its lists load older items with a Show older button."
      source="@bluechip/ui/components/pagination"
      usedIn={[]}
    >
      <InContext className="grid gap-3">
        <span className="text-label text-g-500 tabular-nums">Page {page} of {total}</span>
        <Pagination aria-label="Audit log pages">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious disabled={page === 1} onClick={() => setPage(page - 1)} />
            </PaginationItem>
            {paginationRange(page, total).map((entry, index) => (
              <PaginationItem key={entry === "ellipsis" ? `gap-${index}` : entry}>
                {entry === "ellipsis" ?
                  <PaginationEllipsis /> :
                  (
                    <PaginationLink
                      isActive={entry === page}
                      aria-label={`Page ${entry}`}
                      onClick={() => setPage(entry)}
                    >
                      {entry}
                    </PaginationLink>
                  )}
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext disabled={page === total} onClick={() => setPage(page + 1)} />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </InContext>
      <UsageNote
        when="A table you jump around in by page, like an admin's list. Feeds read better with Show older."
        props={[
          ["paginationRange(page, total)", "The pages to show, with ellipses."],
          ["PaginationLink isActive", "Marks the current page, for screen readers too."]
        ]}
      />
    </KitSection>
  )
}
