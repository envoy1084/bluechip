import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@bluechip/ui/components/hover-card"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@bluechip/ui/components/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bluechip/ui/components/tooltip"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

const NOTIFICATIONS = [
  ["Bought $150.00 of Nvidia", "Tech picker, 2 minutes ago"],
  ["Tech picker needs your approval", "A buy of $150.00 of Nvidia, over its $100 limit"],
  ["$500.00 arrived", "From 0x12ab…9f3e on Base"]
] as const

function Bell({ count }: { readonly count: number }) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative"
            aria-label={count === 0 ? "Notifications" : `Notifications, ${count} unread`}
          />
        }
      >
        <Icon name="bell" size={16} />
        {count === 0 ?
          null :
          (
            <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-blue px-[5px] text-caption-sm font-semibold text-white tabular-nums ring-2 ring-canvas">
              {count}
            </span>
          )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(400px,calc(100vw-32px))] gap-0 overflow-hidden p-0">
        <div className="grid border-b border-g-100 px-4 py-2.5">
          <PopoverTitle>Notifications</PopoverTitle>
          <span className="text-caption text-g-500">{count === 0 ? "You're all caught up" : `${count} unread`}</span>
        </div>
        <ul className="grid">
          {NOTIFICATIONS.slice(0, count === 0 ? 0 : NOTIFICATIONS.length).map(([title, line]) => (
            <li key={title} className="grid gap-0.5 border-b border-g-100 px-4 py-3 last:border-b-0">
              <b className="text-body-sm font-semibold">{title}</b>
              <span className="text-label-sm text-g-500">{line}</span>
            </li>
          ))}
        </ul>
        {count === 0 ? <p className="px-4 py-6 text-center text-label text-g-500">Nothing new.</p> : null}
      </PopoverContent>
    </Popover>
  )
}

export function PopoverSection() {
  return (
    <KitSection
      name="Popover"
      purpose="Content anchored to its trigger and dismissed by a press outside: the notification bell's list. Not modal."
      source="@bluechip/ui/components/popover"
      usedIn={["notifications"]}
    >
      <StateSwitch
        states={[
          {
            label: "Unread",
            render: () => (
              <InContext frame="page" className="flex h-14 items-center justify-end gap-2 px-4">
                <span className="mr-auto text-body-sm font-semibold">Home</span>
                <Bell count={3} />
              </InContext>
            )
          },
          {
            label: "Caught up",
            render: () => (
              <InContext frame="page" className="flex h-14 items-center justify-end gap-2 px-4">
                <span className="mr-auto text-body-sm font-semibold">Home</span>
                <Bell count={0} />
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="A small panel of related things tied to one control. A task that needs your focus is a Dialog."
        props={[
          ["align, side", "Where it sits against the trigger (end, under it, for the bell)."],
          ["PopoverTitle", "Names the panel for screen readers; give it focus on open when the content is a list."]
        ]}
        copy={["An icon trigger's name includes the count: “Notifications, 3 unread”."]}
      />
    </KitSection>
  )
}

export function TooltipSection() {
  return (
    <KitSection
      name="Tooltip"
      purpose="A short line for something that needs it: an icon button's name, a field's help behind its (i), a time's exact moment."
      source="@bluechip/ui/components/tooltip"
      usedIn={["audit", "shared fields"]}
    >
      <InContext frame="sheet" className="grid gap-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="text-[13.5px] font-medium text-g-700">Fair price</span>
          <Tooltip>
            <TooltipTrigger
              aria-label="About fair price: How far the pool's price may be from Chainlink's."
              className="inline-grid size-4 cursor-help place-items-center rounded-full text-g-400 hover:text-g-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              <Icon name="info" size={14} />
            </TooltipTrigger>
            <TooltipContent>How far the pool's price may be from Chainlink's.</TooltipContent>
          </Tooltip>
        </span>
        <span className="text-label text-g-500 tabular-nums">
          <Tooltip>
            <TooltipTrigger render={<time dateTime="2026-11-30T09:02:00Z" className="cursor-default" />}>
              9:02
            </TooltipTrigger>
            <TooltipContent>30 Nov 2026, 09:02:14 London time</TooltipContent>
          </Tooltip>{" "}
          Tech picker bought Nvidia
        </span>
        <div className="flex gap-2">
          {([["copy", "Copy address"], ["refresh", "Check again"], ["pause", "Pause agent"]] as const).map((
            [icon, label]
          ) => (
            <Tooltip key={label}>
              <TooltipTrigger render={<Button variant="secondary" size="icon-sm" aria-label={label} />}>
                <Icon name={icon} />
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </InContext>
      <UsageNote
        when="Help you can do without. Never a problem or anything you must read: those go under the field."
        props={[["side, shortcut", "Where it opens, and a key shown after the text."]]}
        copy={["A phrase or one sentence. The trigger's aria-label carries the same words."]}
      />
    </KitSection>
  )
}

export function HoverCardSection() {
  return (
    <KitSection
      name="Hover card"
      purpose="A preview on hover or focus, for a peek before you go. Not used in the web app yet."
      source="@bluechip/ui/components/hover-card"
      usedIn={[]}
    >
      <InContext frame="sheet">
        <p className="text-body-sm text-g-700">
          Last trade by{" "}
          <HoverCard>
            <HoverCardTrigger
              href="#hover-card"
              className="font-[550] text-blue underline decoration-blue/30 underline-offset-3 hover:decoration-blue"
            >
              Tech picker
            </HoverCardTrigger>
            <HoverCardContent>
              <div className="flex items-start gap-3">
                <AgentAvatar agentId="tech-picker" />
                <div className="grid flex-1 gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-body-sm font-semibold">Tech picker</strong>
                    <StatusPill tone="positive" dot>Active</StatusPill>
                  </div>
                  <p className="text-label text-g-600">Buys from Nvidia, Apple and Microsoft.</p>
                </div>
              </div>
            </HoverCardContent>
          </HoverCard>: bought $150.00 of <TickerChip symbol="NVDA" size="sm" />.
        </p>
      </InContext>
      <UsageNote
        when="A link whose target is worth a glance first. Nothing in it should be the only way to do something."
        props={[["HoverCardTrigger", "A link (href): it opens on hover after a beat, and on focus."]]}
      />
    </KitSection>
  )
}
