import type { AdminUser } from "@bluechip/domain/api/AdminApi"
import { accountArtSeed } from "@bluechip/domain/art/Art"
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { InputGroup, InputGroupButton, InputGroupInput } from "@bluechip/ui/components/input-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import { Link } from "@tanstack/react-router"
import * as Array from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useEffect, useState } from "react"
import { localTimeZone } from "../../../lib/localTime.ts"
import { adminUserPagesAtom, adminUsersAtom } from "../atoms/admin.ts"
import { AdminPage } from "../components/AdminFrame.tsx"
import { userName } from "../model/userText.ts"

// Long enough that a pasted id or address searches once, short enough that typing a name feels live.
const SEARCH_SETTLE_MS = 300

const keyOf = (q: string, pageToken: string | null) => JSON.stringify({ q, pageToken })

/** One page that didn't load, asked for again on its own. */
function PageProblem({ q, pageToken }: Readonly<{ q: string; pageToken: string | null }>) {
  const refresh = useAtomRefresh(adminUsersAtom(keyOf(q, pageToken)))
  return <LoadProblem what="users" onRetry={refresh} size="sm" />
}

// The list's columns, shared by its header and each row.
const ROW =
  "grid grid-cols-[minmax(0,1fr)] gap-1.5 border-b border-g-100 px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_140px] md:items-center md:gap-4"

function UserRow({ user, timeZone }: Readonly<{ user: AdminUser; timeZone: string }>) {
  return (
    <li className={cn(ROW, "relative transition-colors duration-fast ease-brand hover:bg-g-50")}>
      <span className="flex min-w-0 items-center gap-3">
        {user.address === null ?
          <span className="size-[34px] shrink-0 rounded-md bg-g-100" aria-hidden /> :
          <AgentAvatar seed={accountArtSeed(user.address)} size="md" />}
        <span className="grid min-w-0 gap-0.5">
          <Link
            to="/admin/users/$userId"
            params={{ userId: user.id }}
            className="truncate font-[550] text-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-blue"
          >
            {userName(user)}
          </Link>
          <code className="truncate text-caption text-g-500">{user.id}</code>
        </span>
      </span>
      <span className="relative z-1 min-w-0 justify-self-start">
        {user.address === null ?
          <span className="text-label-sm text-g-400">No account yet</span> :
          <AddressChip address={user.address} />}
      </span>
      <span className="text-label-sm text-g-500 tabular-nums">
        Joined {formatDate(DateTime.toDateUtc(user.createdAt), { timeZone, time: false })}
      </span>
    </li>
  )
}

/** Finding a user: by id, account address or the start of their name, newest first, a page at a time. */
export function AdminUsersScreen({ q, onSearch }: Readonly<{ q: string; onSearch: (q: string) => void }>) {
  const [typed, setTyped] = useState(q)
  const [settled] = useDebouncedValue(typed.trim(), { wait: SEARCH_SETTLE_MS })
  // The pages shown, for the search they were loaded for: a new search starts again from its first page.
  const [loadedPages, setLoadedPages] = useState<{ q: string; tokens: ReadonlyArray<string | null> }>({
    q,
    tokens: [null]
  })
  const pageTokens = loadedPages.q === q ? loadedPages.tokens : [null]
  const timeZone = localTimeZone()

  useEffect(() => {
    if (settled !== q) onSearch(settled)
  }, [settled, q, onSearch])

  const results = useAtomValue(adminUserPagesAtom(JSON.stringify({ q, pageTokens })))
  const pages = results.map((result, index) => ({ pageToken: pageTokens[index] ?? null, result }))
  const loaded = pages.flatMap((page) => AsyncResult.isSuccess(page.result) ? [page.result.value] : [])
  const users = loaded.flatMap((page) => page.items)
  const pending = pages.find((page) => !AsyncResult.isSuccess(page.result))
  const nextPageToken = pending === undefined ? loaded.at(-1)?.nextPageToken ?? null : null

  const body = () => {
    if (users.length === 0 && pending !== undefined) {
      return AsyncResult.isInitial(pending.result) ?
        (
          <div aria-busy className="grid">
            {Array.makeBy(
              5,
              (row) => (
                <div key={row} className="grid gap-1.5 border-b border-g-100 px-4 py-3.5 last:border-b-0">
                  <SkeletonBlock className="h-3.5 w-40" />
                  <SkeletonBlock className="h-3 w-64" />
                </div>
              )
            )}
          </div>
        ) :
        <PageProblem q={q} pageToken={pending.pageToken} />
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
          {users.map((user) => <UserRow key={user.id} user={user} timeZone={timeZone} />)}
        </ul>
        {pending === undefined ? null : AsyncResult.isInitial(pending.result) ?
          <SkeletonBlock className="mx-4 my-3 h-4 w-40" /> :
          <PageProblem q={q} pageToken={pending.pageToken} />}
        <div className="flex items-center justify-between gap-2 border-t border-g-100 px-4 py-2.5 text-label-sm text-g-500">
          <span className="tabular-nums">
            {users.length} {users.length === 1 ? "user" : "users"}
            {nextPageToken === null ? "" : " so far"}
          </span>
          {nextPageToken === null ?
            null :
            (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLoadedPages({ q, tokens: [...pageTokens, nextPageToken] })}
              >
                Show more<Icon name="chevron-down" size={14} />
              </Button>
            )}
        </div>
      </>
    )
  }

  return (
    <AdminPage title="Users" icon="user" sub="Find someone to see their plan, usage and history.">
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
    </AdminPage>
  )
}
