import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { PriceChange } from "@bluechip/ui/bluechip/price-change"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { DataTable, type DataTableColumn } from "@bluechip/ui/components/data-table"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from "@bluechip/ui/components/table"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { useMemo, useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { type ExampleStatus, type ExampleTrade, HOLDINGS, stockOf, TRADES } from "../examples.ts"

export function TableSection() {
  const total = HOLDINGS.reduce((sum, [symbol, shares]) => sum + shares * stockOf(symbol).price, 0)

  return (
    <KitSection
      name="Table"
      purpose="Rows you compare across: the audit log, a list of holdings. Numbers align right in tabular figures."
      source="@bluechip/ui/components/table"
      usedIn={["audit"]}
    >
      <InContext>
        <Table>
          <TableCaption>Your stocks</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Stock</TableHead>
              <TableHead scope="col" numeric>Shares</TableHead>
              <TableHead scope="col" numeric>Price</TableHead>
              <TableHead scope="col" numeric>Today</TableHead>
              <TableHead scope="col" numeric>Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {HOLDINGS.map(([symbol, shares]) => {
              const stock = stockOf(symbol)
              return (
                <TableRow key={symbol}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <TickerChip symbol={symbol} size="sm" />
                      {stock.name}
                    </span>
                  </TableCell>
                  <TableCell numeric>{formatShareCount(shares)}</TableCell>
                  <TableCell numeric>{formatMoney(stock.price)}</TableCell>
                  <TableCell numeric>
                    <PriceChange value={stock.change} size="sm" />
                  </TableCell>
                  <TableCell numeric className="font-semibold">{formatMoney(shares * stock.price)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableHead scope="row" colSpan={4}>Total</TableHead>
              <TableCell numeric>{formatMoney(total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </InContext>
      <UsageNote
        when="Data you read across columns. A list you tap into (holdings, activity) is rows of its own component."
        props={[
          ["TableHead numeric, TableCell numeric", "Right-aligned, tabular figures."],
          ["TableCaption", "Names the table for screen readers, shown above it."]
        ]}
        copy={["Headers are one or two words. Money with cents, shares as formatShareCount writes them."]}
      />
    </KitSection>
  )
}

const TONE: Readonly<Record<ExampleStatus, StatusTone>> = {
  "Filled": "positive",
  "Blocked": "negative",
  "Needs your approval": "pending",
  "Didn't go through": "negative"
}

const COLUMNS: ReadonlyArray<DataTableColumn<ExampleTrade>> = [
  {
    id: "stock",
    header: "Stock",
    cell: (trade) => <TickerChip symbol={trade.symbol} size="sm" />,
    sortValue: (trade) => trade.symbol,
    hideable: false
  },
  {
    id: "agent",
    header: "Agent",
    cell: (trade) => (
      <span className="flex items-center gap-2">
        <AgentAvatar agentId={trade.agent.id} size="sm" />
        {trade.agent.name}
      </span>
    ),
    sortValue: (trade) => trade.agent.name
  },
  {
    id: "trade",
    header: "Trade",
    cell: (trade) => `${trade.side === "buy" ? "Buy" : "Sell"} ${formatMoney(trade.dollars)}`,
    sortValue: (trade) => trade.dollars,
    numeric: true
  },
  {
    id: "status",
    header: "Status",
    cell: (trade) => <StatusPill tone={TONE[trade.status]}>{trade.status}</StatusPill>,
    sortValue: (trade) => trade.status
  },
  {
    id: "day",
    header: "Day",
    cell: (trade) => <span className="text-g-500 tabular-nums">{trade.day} Nov</span>,
    sortValue: (trade) => trade.day
  }
]

const NONE: ReadonlyArray<ExampleTrade> = []

export function DataTableSection() {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  // A stable array per search, so the table keeps its page while you select rows.
  const rows = useMemo(
    () =>
      TRADES.filter((trade) =>
        needle === "" || trade.symbol.toLowerCase().includes(needle) ||
        trade.agent.name.toLowerCase().includes(needle) || stockOf(trade.symbol).name.toLowerCase().includes(needle)
      ),
    [needle]
  )

  return (
    <KitSection
      name="Data table"
      purpose="A table you work with: sort, search, pick rows, choose columns, page through. Not used in the web app yet."
      source="@bluechip/ui/components/data-table"
      usedIn={[]}
    >
      <StateSwitch
        states={[
          {
            label: "Rows",
            render: () => (
              <InContext>
                <DataTable
                  caption="Agents' trades"
                  columns={COLUMNS}
                  rows={rows}
                  getRowId={(trade) => trade.id}
                  defaultSort={{ column: "day", direction: "descending" }}
                  pageSize={6}
                  selectable
                  rowLabel={(trade) => `Pick ${trade.agent.name}'s trade of ${trade.symbol}`}
                  toolbar={
                    <InputGroup size="sm" className="w-[min(100%,300px)] bg-white">
                      <Icon name="search" size={16} />
                      <InputGroupInput
                        aria-label="Search trades"
                        placeholder="Search by stock or agent"
                        value={query}
                        onValueChange={setQuery}
                      />
                    </InputGroup>
                  }
                  empty={
                    <Empty variant="plain" size="sm">
                      <EmptyTitle>No trades match “{query.trim()}”</EmptyTitle>
                      <EmptyDescription>Try a stock like NVDA, or an agent's name.</EmptyDescription>
                      <EmptyContent>
                        <Button variant="secondary" size="sm" onClick={() => setQuery("")}>Clear the search</Button>
                      </EmptyContent>
                    </Empty>
                  }
                />
              </InContext>
            )
          },
          {
            label: "Nothing yet",
            render: () => (
              <InContext>
                <DataTable
                  caption="Agents' trades"
                  columns={COLUMNS}
                  rows={NONE}
                  getRowId={(trade) => trade.id}
                  empty={
                    <Empty variant="plain" size="sm">
                      <EmptyTitle>No trades yet</EmptyTitle>
                      <EmptyDescription>Your agents' trades show up here.</EmptyDescription>
                    </Empty>
                  }
                />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="An admin's or a power view of many rows. People's own lists stay simple rows."
        props={[
          ["columns", "id, header, cell, and sortValue to sort; numeric aligns right; hideable false keeps it shown."],
          ["rows, getRowId", "Keep rows a stable array per filter so the page and the picked rows stay."],
          ["selectable, rowLabel", "A checkbox per row, named in words."],
          ["toolbar, empty", "What sits above it, and what shows with no rows."]
        ]}
      />
    </KitSection>
  )
}
