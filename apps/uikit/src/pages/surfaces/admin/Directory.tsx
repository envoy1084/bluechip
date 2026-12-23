// The console's lists: finding a user (`AdminUsersScreen.tsx`) and everyone's feedback (`AdminFeedbackScreen.tsx`).
// Every user and message here is an example.
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupButton, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"

interface User {
  readonly id: string
  readonly name: string
  readonly address: string | null
  readonly joined: string
}

const USERS: ReadonlyArray<User> = [
  {
    id: "usr_01JDX3Q8MAYA",
    name: "Maya",
    address: "0x5aE1c2B3d4E5f60718293a4B5c6D7e8F9012A3b4",
    joined: "Mon 30 Nov 2026"
  },
  {
    id: "usr_01JDW7K2OMAR",
    name: "Omar",
    address: "0x9C0d1E2f3A4b5C6d7E8f9A0b1C2d3E4f5A6b7C8d",
    joined: "Fri 20 Nov 2026"
  },
  { id: "usr_01JDV0P4NEW1", name: "usr_01JDV0P4NEW1", address: null, joined: "Thu 19 Nov 2026" }
]

// The list's columns, shared by its header and each row.
const ROW =
  "grid grid-cols-[minmax(0,1fr)] gap-1.5 border-b border-g-100 px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_140px] md:items-center md:gap-4"

/** Finding a user by id, account address or the start of their name, newest first. */
export function UsersList({ state = "ready" }: Readonly<{ state?: "ready" | "loading" }>) {
  const [typed, setTyped] = useState("")
  const q = typed.trim().toLowerCase()
  const users = USERS.filter((user) =>
    q === "" || user.id.toLowerCase() === q || user.address?.toLowerCase() === q ||
    user.name.toLowerCase().startsWith(q)
  )

  const body = () => {
    if (state === "loading") {
      return (
        <div aria-busy className="grid">
          {[0, 1, 2].map((row) => (
            <div key={row} className="grid gap-1.5 border-b border-g-100 px-4 py-3.5 last:border-b-0">
              <SkeletonBlock className="h-3.5 w-40" />
              <SkeletonBlock className="h-3 w-64" />
            </div>
          ))}
        </div>
      )
    }
    if (users.length === 0) {
      return (
        <IllustratedEmpty illustration="notebook" size={110} variant="plain" compact title="Nobody matches">
          Search by a user's id, their account's address, or the start of their name.
        </IllustratedEmpty>
      )
    }
    return (
      <>
        <div aria-hidden className={cn(ROW, "py-2.5 text-caption font-semibold text-g-500 max-md:hidden")}>
          <span>User</span>
          <span>Account</span>
          <span>Joined</span>
        </div>
        <ul aria-label="Users">
          {users.map((user) => (
            <li key={user.id} className={cn(ROW, "relative transition-colors duration-fast ease-brand hover:bg-g-50")}>
              <span className="flex min-w-0 items-center gap-3">
                {user.address === null ?
                  <span className="size-[34px] shrink-0 rounded-md bg-g-100" aria-hidden /> :
                  <AgentAvatar seed={user.address} size="md" />}
                <span className="grid min-w-0 gap-0.5">
                  <a href="#users" className="truncate font-[550] text-ink">{user.name}</a>
                  <code className="truncate text-caption text-g-500">{user.id}</code>
                </span>
              </span>
              <span className="relative z-1 min-w-0 justify-self-start">
                {user.address === null ?
                  <span className="text-label-sm text-g-400">No account yet</span> :
                  <AddressChip address={user.address} />}
              </span>
              <span className="text-label-sm text-g-500 tabular-nums">Joined {user.joined}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-g-100 px-4 py-2.5 text-label-sm text-g-500">
          <span className="tabular-nums">{users.length} {users.length === 1 ? "user" : "users"}</span>
        </div>
      </>
    )
  }

  return (
    <div className="grid gap-3">
      <InputGroup className="h-11 bg-white shadow-e1">
        <Icon name="search" size={16} />
        <InputGroupInput
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.currentTarget.value)}
          placeholder="User id, account address or name"
          aria-label="Find a user"
          autoComplete="off"
          spellCheck={false}
        />
        {typed === "" ? null : (
          <InputGroupButton aria-label="Clear the search" onClick={() => setTyped("")}>
            <Icon name="close" size={14} />
          </InputGroupButton>
        )}
      </InputGroup>
      <div className="min-w-0 overflow-hidden rounded-lg bg-white shadow-e2">{body()}</div>
    </div>
  )
}

type Status = "new" | "seen" | "resolved"

interface Feedback {
  readonly id: string
  readonly source: "user" | "assistant" | "automatic"
  readonly kind: string
  readonly rating: "up" | "down" | null
  readonly from: string
  readonly text: string | null
  readonly user: string
  readonly about: ReadonlyArray<readonly [string, string]>
  readonly status: Status
}

const FEEDBACK: ReadonlyArray<Feedback> = [
  {
    id: "1",
    source: "user",
    kind: "Looks wrong",
    rating: "down",
    from: "A user, Wed 23 Dec, 10:02",
    text: "It said Nimbus bought Apple, but it was Nvidia.",
    user: "usr_01JDX3Q8MAYA",
    about: [["Conversation", "cnv_01JDX9"], ["Answer", "msg_01JDXA"], ["Model", "claude-haiku"]],
    status: "new"
  },
  {
    id: "2",
    source: "automatic",
    kind: "Something broke",
    rating: null,
    from: "bluechip in Telegram, Tue 22 Dec, 18:40",
    text: null,
    user: "usr_01JDW7K2OMAR",
    about: [["Tool", "proposeTrades, call tc_01JDW8"], ["Failure", "ParseError"], ["Release", "2026.12.22"]],
    status: "seen"
  }
]

const STATUS_TONE = { new: "pending", seen: "neutral", resolved: "positive" } as const
const STATUS_LABELS = { new: "New", seen: "Seen", resolved: "Resolved" } as const
const SOURCE_ICONS = { user: "user", assistant: "chat", automatic: "zap" } as const

const STATUSES = [
  { value: "new", label: "New" },
  { value: "seen", label: "Seen" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All" }
] as const

/** One piece of feedback: who told it and what, what it was about, and moving it on (admins only). */
function FeedbackItem({ feedback, canChange, onMove }: Readonly<{
  feedback: Feedback
  canChange: boolean
  onMove: (status: Status) => void
}>) {
  return (
    <li className="grid gap-3.5 rounded-lg bg-white p-5 shadow-e2">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-g-50 text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-100)]">
          <Icon name={SOURCE_ICONS[feedback.source]} size={16} />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <b className="text-body-sm font-semibold">{feedback.kind}</b>
            {feedback.rating === null ?
              null :
              (
                <StatusPill tone={feedback.rating === "up" ? "positive" : "negative"}>
                  Thumb {feedback.rating}
                </StatusPill>
              )}
          </span>
          <span className="text-label-sm text-g-500">{feedback.from}</span>
        </div>
        <StatusPill tone={STATUS_TONE[feedback.status]}>{STATUS_LABELS[feedback.status]}</StatusPill>
      </div>
      {feedback.text === null ? null : <p className="text-[14.5px] whitespace-pre-wrap text-ink">{feedback.text}</p>}
      <dl className="grid gap-x-4 gap-y-1 rounded-md px-3.5 py-3 text-caption surface-well sm:grid-cols-[max-content_1fr]">
        <dt className="text-g-500">User</dt>
        <dd className="min-w-0 truncate">
          <a href="#feedback-inbox" className="text-blue hover:underline">{feedback.user}</a>
        </dd>
        {feedback.about.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-g-500">{label}</dt>
            <dd className="min-w-0 font-mono break-all text-g-700">{value}</dd>
          </div>
        ))}
      </dl>
      {canChange && feedback.status !== "resolved" ?
        (
          <div className="flex justify-end gap-2">
            {feedback.status === "new" ?
              <Button size="sm" variant="secondary" onClick={() => onMove("seen")}>Mark seen</Button> :
              null}
            <Button size="sm" variant="secondary" onClick={() => onMove("resolved")}>Resolve</Button>
          </div>
        ) :
        null}
    </li>
  )
}

/** Everyone's feedback, narrowed by where the team stands with it; admins move it on, support reads it. */
export function FeedbackInbox({ support = false }: Readonly<{ support?: boolean }>) {
  const [items, setItems] = useState(FEEDBACK)
  const [status, setStatus] = useState<Status | "all">("all")
  const shown = items.filter((each) => status === "all" || each.status === status)

  return (
    <div className="grid gap-3">
      <FilterTabs label="Status" value={status} options={STATUSES} onChange={setStatus} />
      {shown.length === 0 ?
        (
          <IllustratedEmpty illustration="notebook" size={110} compact title={`No ${status} feedback`}>
            Try another status or source.
          </IllustratedEmpty>
        ) :
        (
          <ul className="grid gap-3" aria-label="Feedback">
            {shown.map((feedback) => (
              <FeedbackItem
                key={feedback.id}
                feedback={feedback}
                canChange={!support}
                onMove={(next) =>
                  setItems(items.map((each) => each.id === feedback.id ? { ...each, status: next } : each))}
              />
            ))}
          </ul>
        )}
    </div>
  )
}
