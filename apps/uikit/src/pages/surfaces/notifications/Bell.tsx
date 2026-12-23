// The bell in every page's top bar and its panel, the notification center (`NotificationBell`, `NotificationRow` and
// `NotificationActions` in the web's notifications feature).
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@bluechip/ui/components/popover"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { ACTION_LABELS, DAYS, type NotificationAction, type NotificationExample } from "./examples.ts"

export type CenterState = "list" | "caughtUp" | "nothing" | "loading" | "failed"

/**
 * What a notification still lets you do right here: Review, Pause all agents, Cancel recovery. The kit's Cancel
 * recovery fails once, to show Try again.
 */
function NotificationActions({ actions }: { readonly actions: ReadonlyArray<NotificationAction> }) {
  const [state, setState] = useState<Partial<Record<NotificationAction, "busy" | "done" | "failed">>>({})
  const run = (action: NotificationAction) => {
    const failsFirst = action === "cancelRecovery" && state[action] === undefined
    setState((current) => ({ ...current, [action]: "busy" }))
    setTimeout(() => setState((current) => ({ ...current, [action]: failsFirst ? "failed" : "done" })), 700)
  }

  return (
    <div className="flex flex-wrap gap-1.5 pt-1.5">
      {actions.map((action) => (
        <Button
          key={action}
          variant={action === "cancelRecovery" && state[action] !== "done" ? "danger" : "secondary"}
          size="xs"
          loading={state[action] === "busy"}
          disabled={state[action] === "done"}
          onClick={() => run(action)}
        >
          <Icon name={state[action] === "done" ? "check" : ACTION_LABELS[action].icon} size={12} />
          {state[action] === "done" ?
            ACTION_LABELS[action].done :
            state[action] === "failed" ?
            "Try again" :
            ACTION_LABELS[action].idle}
        </Button>
      ))}
    </div>
  )
}

/** One notification: its icon, title, sentence and time, unread ones tinted with a dot, then what it lets you do. */
function NotificationRow({ notification, onOpen }: {
  readonly notification: NotificationExample
  readonly onOpen: () => void
}) {
  return (
    <li className={cn("relative rounded-md transition-colors duration-fast", notification.unread && "bg-blue-50/60")}>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3 rounded-md px-3 pt-2.5 pb-2.5 text-left transition-colors duration-fast hover:bg-g-50 focus-visible:bg-g-50 focus-visible:outline-none"
      >
        <span
          className={cn(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full",
            notification.security === true ? "bg-loss-wash text-loss" : "bg-white text-blue shadow-e1"
          )}
        >
          <Icon name={notification.icon} size={15} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex items-baseline justify-between gap-3">
            <b
              className={cn(
                "text-label leading-snug",
                notification.unread ? "font-semibold" : "font-medium text-g-700"
              )}
            >
              {notification.title}
            </b>
            <time className="shrink-0 text-caption-sm whitespace-nowrap text-g-400 tabular-nums">
              {notification.time}
            </time>
          </span>
          <span className="text-label-sm leading-snug text-g-500">{notification.body}</span>
        </span>
        {notification.unread ? <i aria-label="Unread" className="mt-2 size-2 shrink-0 rounded-full bg-blue" /> : null}
      </button>
      {notification.actions === undefined ? null : (
        <div className="pr-3 pb-2.5 pl-[56px]">
          <NotificationActions actions={notification.actions} />
        </div>
      )}
    </li>
  )
}

/** Which notifications are unread: opening one reads it, Mark all read reads them all. */
function useUnread(state: CenterState) {
  const all = DAYS.flatMap((day) => day.notifications)
  const [unread, setUnread] = useState<ReadonlyArray<string>>(
    state === "list" ? all.filter((each) => each.unread).map((each) => each.id) : []
  )
  return {
    unread,
    read: (id: string) => setUnread(unread.filter((each) => each !== id)),
    readAll: () => setUnread([])
  }
}

/** The center's body: today's then earlier, or nothing yet, loading or failed. */
function CenterList({ state, unread, onOpen }: {
  readonly state: CenterState
  readonly unread: ReadonlyArray<string>
  readonly onOpen: (id: string) => void
}) {
  const [retried, setRetried] = useState(false)

  if (state === "loading") {
    return (
      <div aria-busy className="grid gap-1.5 p-1.5">
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
      </div>
    )
  }
  if (state === "failed" && !retried) {
    return <LoadProblem what="your notifications" size="sm" onRetry={() => setRetried(true)} />
  }
  if (state === "nothing") {
    return (
      <IllustratedEmpty illustration="bell" size={88} variant="plain" compact title="Nothing yet">
        Trades, approvals, your agents' news and account safety show up here.
      </IllustratedEmpty>
    )
  }

  return DAYS.map((day) => (
    <section key={day.title} aria-label={day.title} className="grid gap-0.5 pb-1">
      <h3 className="px-3 pt-2 pb-1 text-caption font-semibold text-g-500">{day.title}</h3>
      <ul className="grid gap-0.5">
        {day.notifications.map((notification) => (
          <NotificationRow
            key={notification.id}
            notification={{ ...notification, unread: unread.includes(notification.id) }}
            onOpen={() => onOpen(notification.id)}
          />
        ))}
      </ul>
    </section>
  ))
}

/** The center: its header with Mark all read, the list, then the way to notification settings. */
export function NotificationCenter({ state, title }: { readonly state: CenterState; readonly title?: "popover" }) {
  const { unread, read, readAll } = useUnread(state)

  return (
    <>
      <div className="flex min-h-[52px] items-center justify-between gap-2 border-b border-g-100 py-2 pr-2 pl-4">
        <div className="grid">
          {title === "popover" ?
            <PopoverTitle>Notifications</PopoverTitle> :
            <h2 className="text-label font-semibold">Notifications</h2>}
          <span className="text-caption text-g-500">
            {unread.length === 0 ? "You're all caught up" : `${unread.length} unread`}
          </span>
        </div>
        {unread.length === 0 ? null : (
          <Button variant="ghost" size="xs" onClick={readAll}>
            <Icon name="check" size={12} />Mark all read
          </Button>
        )}
      </div>
      <div className="max-h-[min(480px,65vh)] overflow-y-auto p-1.5">
        <CenterList state={state} unread={unread} onOpen={read} />
      </div>
      <div className="border-t border-g-100 p-1.5">
        <Button variant="ghost" size="sm" className="w-full justify-center">
          <Icon name="settings" size={14} />Notification settings
        </Button>
      </div>
    </>
  )
}

/** The bell with how many you haven't read; its panel opens under it. */
export function NotificationBell({ count = 3, state = "list" }: {
  readonly count?: number
  readonly state?: CenterState
}) {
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
            <span className="absolute -top-1 left-[calc(50%+2px)] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-blue px-[5px] text-caption-sm font-semibold text-white tabular-nums ring-2 ring-canvas">
              {count > 99 ? "99+" : count}
            </span>
          )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[400px] gap-0 overflow-hidden p-0">
        <NotificationCenter state={count === 0 && state === "list" ? "caughtUp" : state} title="popover" />
      </PopoverContent>
    </Popover>
  )
}
