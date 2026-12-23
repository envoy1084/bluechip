// One entry of the audit log as a table row, and the example days of entries (`AuditRow` in the web's audit feature).
import { AccountAvatar, AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { TableCell } from "@bluechip/ui/components/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bluechip/ui/components/tooltip"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"

const TONE = {
  gain: "bg-gain-wash text-gain",
  loss: "bg-loss-wash text-loss",
  warn: "bg-warn-wash text-warn",
  plain: "bg-g-100 text-g-600"
} as const

interface AuditEntry {
  readonly id: string
  readonly when: string
  readonly exact: string
  readonly who: "you" | "agent" | "bluechip"
  readonly whoName: string
  readonly icon: IconName
  readonly tone: keyof typeof TONE
  readonly what: string
  readonly about: string | null
  /** Through what it was done, as the record says it: The app, Telegram, The assistant, bluechip, on its own. */
  readonly via: string
  readonly outcome?: "Refused" | "Failed"
  readonly reason?: string
  readonly browser?: string
  readonly ids: ReadonlyArray<string>
  /** What changed, as its record's JSON; most entries have none. */
  readonly changes?: string
}

export const DAYS: ReadonlyArray<readonly [string, ReadonlyArray<AuditEntry>]> = [
  ["Today", [
    {
      id: "a1",
      via: "bluechip, on its own",
      outcome: "Refused",
      reason: "Blocked by Max in one stock. It would put over 30% of your money in Nvidia.",
      ids: ["Entry", "Trade", "Agent"],
      when: "12 min ago",
      exact: "Mon 30 Nov 2026, 10:02:15",
      who: "agent",
      whoName: "Nimbus",
      icon: "chart-line",
      tone: "loss",
      what: "A rule stopped a trade",
      about: "Buy $120.00 of Nvidia"
    },
    {
      id: "a2",
      via: "bluechip, on its own",
      ids: ["Entry", "Trade", "Agent"],
      when: "2 h ago",
      exact: "Mon 30 Nov 2026, 08:05:41",
      who: "agent",
      whoName: "Nimbus",
      icon: "chart-line",
      tone: "gain",
      what: "A trade filled",
      about: "Buy $50.00 of Nvidia"
    },
    {
      id: "a3",
      via: "The app",
      browser: "Safari 18 on macOS",
      ids: ["Entry", "Device"],
      when: "3 h ago",
      exact: "Mon 30 Nov 2026, 07:12:03",
      who: "you",
      whoName: "You",
      icon: "desktop",
      tone: "plain",
      what: "Safari on Mac signed in",
      about: "Security"
    }
  ]],
  ["Yesterday", [
    {
      id: "a4",
      via: "The app",
      browser: "Safari 18 on macOS",
      ids: ["Entry", "Agent"],
      changes: `{\n  "maxPerTrade": { "from": 100, "to": 150 }\n}`,
      when: "21:40",
      exact: "Sun 29 Nov 2026, 21:40:10",
      who: "you",
      whoName: "You",
      icon: "agent",
      tone: "plain",
      what: "You changed Nimbus's rules with Face ID",
      about: "Nimbus"
    },
    {
      id: "a5",
      via: "bluechip, on its own",
      ids: ["Entry", "Agent"],
      when: "21:40",
      exact: "Sun 29 Nov 2026, 21:40:18",
      who: "bluechip",
      whoName: "bluechip",
      icon: "agent",
      tone: "gain",
      what: "Nimbus's rules are in force onchain",
      about: "Nimbus"
    }
  ]]
]

const avatarClassName = "size-5 rounded-full [&_canvas]:w-3.5"

/** A link to what an entry was about: its agent, trade, security setting and so on (the kit's go nowhere). */
function AboutLink({ label, className }: { readonly label: string; readonly className?: string }) {
  return (
    <a
      href="#audit-log"
      className={cn(
        "relative z-1 inline-flex max-w-full items-center gap-1 truncate rounded-[5px] text-g-700 underline-offset-4 hover:text-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue",
        className
      )}
    >
      <span className="truncate">{label}</span>
    </a>
  )
}

function Who({ entry }: { readonly entry: AuditEntry }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {entry.who === "you" ?
        <AccountAvatar size="sm" label="" aria-hidden className={avatarClassName} /> :
        entry.who === "agent" ?
        <AgentAvatar seed="agt_01JDX4N7NIMBUS" size="sm" className={avatarClassName} /> :
        (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white shadow-e1">
            <LogoMark size={12} aria-hidden />
          </span>
        )}
      <span className="truncate font-[550] text-g-700">{entry.whoName}</span>
    </span>
  )
}

/** One entry as a row: when, who, what happened with its kind's icon, what it was about; it opens its record. */
export function AuditRow(
  { entry, open: initiallyOpen = false }: { readonly entry: AuditEntry; readonly open?: boolean }
) {
  const [open, setOpen] = useState(initiallyOpen)
  const cell = "border-b border-g-100 py-2.5 align-middle"

  return (
    <>
      <tr
        data-open={open ? "" : undefined}
        className="group relative transition-colors duration-fast ease-brand hover:bg-g-50 data-open:bg-g-50"
      >
        <TableCell className={`${cell} w-[104px] pr-2 pl-4 whitespace-nowrap text-g-500 tabular-nums max-md:hidden`}>
          <Tooltip>
            <TooltipTrigger render={<time className="relative z-1 cursor-default" />}>{entry.when}</TooltipTrigger>
            <TooltipContent>{entry.exact}</TooltipContent>
          </Tooltip>
        </TableCell>
        <TableCell className={`${cell} w-[170px] max-w-[170px] px-2 max-md:hidden`}>
          <Who entry={entry} />
        </TableCell>
        <TableCell className={`${cell} pr-2 pl-4 whitespace-normal md:pl-2`}>
          <span className="flex min-w-0 items-center gap-3">
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-[8px]", TONE[entry.tone])}>
              <Icon name={entry.icon} size={15} />
            </span>
            <span className="grid min-w-0 gap-0.5">
              <span className="text-[13.5px] leading-snug font-[550] text-ink">{entry.what}</span>
              <span className="truncate text-label-sm text-g-500 md:hidden">
                {entry.whoName}, {entry.when.toLowerCase()}
              </span>
            </span>
          </span>
        </TableCell>
        <TableCell className={`${cell} w-[190px] max-w-[190px] px-2 text-label max-md:hidden`}>
          {entry.about === null
            ? <span className="text-g-400">None</span>
            : <AboutLink label={entry.about} />}
        </TableCell>
        <TableCell className={`${cell} w-11 pr-3 pl-1 text-right`}>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Details: ${entry.what}`}
            onClick={() => setOpen(!open)}
            className="inline-grid size-7 cursor-pointer place-items-center rounded-[7px] text-g-400 transition-colors duration-fast ease-brand group-hover:text-g-600 hover:bg-g-100 focus-visible:outline-2 focus-visible:outline-blue after:absolute after:inset-0 after:content-['']"
          >
            <Icon
              name="chevron-down"
              size={16}
              className={cn("transition-transform duration-base ease-brand", open && "rotate-180")}
            />
          </button>
        </TableCell>
      </tr>
      {open ?
        (
          <tr className="bg-g-50">
            <TableCell colSpan={5} className="border-b border-g-100 px-4 pt-1 pb-4 whitespace-normal md:pl-[130px]">
              <div className="grid gap-3 rounded-md bg-white p-3.5 shadow-e1">
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 text-label-sm">
                  <dt className="text-g-500">Who</dt>
                  <dd className="text-g-700">{entry.whoName}</dd>
                  {[
                    ["When", entry.exact],
                    ["Through", entry.via],
                    ...(entry.outcome === undefined ? [] : [["Outcome", entry.outcome]]),
                    ...(entry.reason === undefined ? [] : [["Reason", entry.reason]]),
                    ...(entry.browser === undefined ? [] : [["Browser", entry.browser]])
                  ].map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-g-500">{label}</dt>
                      <dd className="text-g-700">{value}</dd>
                    </div>
                  ))}
                  {entry.about === null ? null : (
                    <>
                      <dt className="text-g-500">Open</dt>
                      <dd>
                        <AboutLink label={entry.about} className="text-blue" />
                      </dd>
                    </>
                  )}
                  <dt className="text-g-500">Ids</dt>
                  <dd className="flex flex-wrap gap-1">
                    {entry.ids.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-0.5 rounded-full bg-g-50 py-px pr-px pl-2 text-caption text-g-600 shadow-[inset_0_0_0_1px_var(--color-g-100)]"
                      >
                        {label}
                        <CopyButton
                          text={`example_${label.toLowerCase()}_id`}
                          what={`the ${label.toLowerCase()}'s id`}
                          className="size-[18px]"
                        />
                      </span>
                    ))}
                  </dd>
                </dl>
                {entry.changes === undefined ?
                  null :
                  (
                    <pre className="max-h-[280px] overflow-auto rounded-sm bg-g-50 p-3 font-mono text-[12px] leading-relaxed text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-100)]">
                      {entry.changes}
                    </pre>
                  )}
              </div>
            </TableCell>
          </tr>
        ) :
        null}
    </>
  )
}
