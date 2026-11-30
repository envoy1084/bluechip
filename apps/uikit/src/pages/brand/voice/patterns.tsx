import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@bluechip/ui/components/alert-dialog"
import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatDate, formatMoney, formatPercent, formatRelative } from "@bluechip/ui/lib/format"
import type { ReactNode } from "react"
import { InContext, KitSection } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { PATTERNS } from "./content.ts"

const AT = Date.UTC(2026, 10, 23, 14, 30)

function YesNo({ yes, no }: { readonly yes: ReadonlyArray<string>; readonly no: ReadonlyArray<string> }) {
  return (
    <div className="grid gap-2 text-label">
      <ul className="flex flex-wrap items-center gap-1.5">
        <Icon name="check" size={14} className="text-gain" />
        {yes.map((line) => <li key={line} className="rounded-full bg-gain-wash px-2.5 py-0.5 text-gain">{line}</li>)}
      </ul>
      <ul className="flex flex-wrap items-center gap-1.5">
        <Icon name="close" size={14} className="text-loss" />
        {no.map((line) => (
          <li key={line} className="rounded-full bg-loss-wash px-2.5 py-0.5 text-loss line-through">{line}</li>
        ))}
      </ul>
    </div>
  )
}

function Pattern(
  { pattern, children }: { readonly pattern: keyof typeof PATTERNS; readonly children: ReactNode }
) {
  const { rule, yes, no } = PATTERNS[pattern]
  return (
    <div className="grid gap-3">
      <InContext frame="sheet" className="grid gap-3">{children}</InContext>
      <p className="text-body-sm text-g-700">{rule}</p>
      <YesNo yes={yes} no={no} />
    </div>
  )
}

export function PatternsSection() {
  return (
    <KitSection name="Patterns" purpose="Six shapes most interface copy takes." source="apps/web/src">
      <StateSwitch
        label="Pattern"
        states={[
          {
            label: "Buttons",
            render: () => (
              <Pattern pattern="buttons">
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary">Keep my limit</Button>
                  <Button>
                    <Icon name="face-id" size={16} />Approve with Face ID
                  </Button>
                </div>
              </Pattern>
            )
          },
          {
            label: "Errors",
            render: () => (
              <Pattern pattern="errors">
                <Alert variant="destructive">
                  <AlertTitle>Your buy didn't go through</AlertTitle>
                  <AlertDescription>
                    The pool's price is 1.40% off Chainlink's, more than the 1% allowed. Nothing was bought.
                  </AlertDescription>
                </Alert>
              </Pattern>
            )
          },
          {
            label: "Empty states",
            render: () => (
              <Pattern pattern="empty">
                <Empty variant="plain" size="sm">
                  <EmptyTitle>No activity yet</EmptyTitle>
                  <EmptyDescription>Your trades, deposits and withdrawals show up here.</EmptyDescription>
                  <EmptyContent>
                    <Button variant="secondary" size="sm">
                      <Icon name="plus" size={14} />Add cash
                    </Button>
                  </EmptyContent>
                </Empty>
              </Pattern>
            )
          },
          {
            label: "Toasts",
            render: () => (
              <Pattern pattern="toasts">
                <Button
                  variant="secondary"
                  className="justify-self-start"
                  onClick={() =>
                    toast.success("Paused 3 agents", {
                      description: "None of them trade until you resume them.",
                      action: { label: "Undo", onClick: () => toast.success("Resumed 3 agents") }
                    })}
                >
                  <Icon name="pause" size={16} />Pause all agents
                </Button>
              </Pattern>
            )
          },
          {
            label: "Confirmations",
            render: () => (
              <Pattern pattern="confirmations">
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="danger" className="justify-self-start" />}>
                    <Icon name="trash" size={16} />Delete chat
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogIcon name="trash" />
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
                      <AlertDialogDescription>
                        “Buy Nvidia on Fridays” goes for good. Agents and automations it made stay as they are.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep it</AlertDialogCancel>
                      <AlertDialogAction onClick={() => toast.success("Chat deleted")}>Delete chat</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </Pattern>
            )
          },
          {
            label: "Numbers",
            render: () => (
              <Pattern pattern="numbers">
                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 tabular-nums">
                  <b className="text-title-2 font-semibold">{formatMoney(12480.36)}</b>
                  <span className="font-[550] text-gain">{formatPercent(1.83, { arrow: true })}</span>
                  <span className="text-g-600">{formatMoney(-3, { signed: true })}</span>
                  <span className="text-g-500">{formatRelative(AT - 120_000, AT)}</span>
                  <span className="text-g-500">{formatDate(AT, { timeZone: "UTC", zone: true })}</span>
                </div>
              </Pattern>
            )
          }
        ]}
      />
    </KitSection>
  )
}
