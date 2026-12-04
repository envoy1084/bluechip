import { type ReactNode, useId } from "react"
import { Button } from "../components/button.tsx"
import { Checkbox } from "../components/checkbox.tsx"
import { Icon } from "../icons/icon.tsx"
import { SettingsRow } from "../layout/settings-section.tsx"
import { cn } from "../lib/cn.ts"
import { StatusPill } from "./status-pill.tsx"

/** An agent's listing on ERC-8004, as its page and profile show it. */
export interface Erc8004ListingView {
  readonly agentId: string
  readonly active: boolean
  /** Its name holds ENSIP-25's record for this listing. */
  readonly ensip25: boolean
  /** Its token on the block explorer. */
  readonly tokenHref?: string | undefined
  /** Its registration file. */
  readonly fileHref?: string | undefined
}

/** Where an agent stands on ERC-8004: not listed, being listed, listed, or not offered on this network. */
export type Erc8004RowStatus = "notListed" | "listing" | "listed" | "notOffered"

export interface Erc8004RowProps {
  readonly status: Erc8004RowStatus
  /** Once listed. */
  readonly listing?: Erc8004ListingView
  /** One line on what listing means, while it's offered. */
  readonly explainer?: ReactNode
  /** Asks for Face ID and lists it. */
  readonly onList?: () => void
  readonly busy?: boolean
  /** Why listing didn't go; a cancelled Face ID is `quiet`. */
  readonly problem?: { readonly text: string; readonly quiet: boolean } | undefined
}

const link = "inline-flex items-center gap-1 font-medium text-blue hover:underline"

/** The token and the registration file, as links. */
function ListingLinks({ listing }: Readonly<{ listing: Erc8004ListingView }>) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {listing.tokenHref === undefined ?
        null :
        (
          <a href={listing.tokenHref} target="_blank" rel="noreferrer" className={link}>
            Token on Basescan<Icon name="external" size={12} />
          </a>
        )}
      {listing.fileHref === undefined ?
        null :
        (
          <a href={listing.fileHref} target="_blank" rel="noreferrer" className={link}>
            Registration file<Icon name="external" size={12} />
          </a>
        )}
    </span>
  )
}

/** Its listing's state as pills: verified by ENSIP-25, and inactive while it is. */
function ListingPills({ listing }: Readonly<{ listing: Erc8004ListingView }>) {
  return (
    <>
      {listing.ensip25 ? <StatusPill tone="positive" icon="check">Vouched for by its name</StatusPill> : null}
      {listing.active ? null : <StatusPill tone="neutral">Inactive</StatusPill>}
    </>
  )
}

/**
 * An agent's ERC-8004 row on its page: listed (its id, links and whether ENSIP-25 verifies it), or List on ERC-8004
 * (one Face ID) with what that means, or that this network doesn't offer it.
 */
export function Erc8004Row({ status, listing, explainer, onList, busy = false, problem }: Erc8004RowProps) {
  if (status === "listed" && listing !== undefined) {
    return (
      <SettingsRow
        title="Agent directory"
        description={
          <span className="grid gap-1.5">
            <span>Listed as agent #{listing.agentId}</span>
            <ListingLinks listing={listing} />
          </span>
        }
      >
        <span className="flex flex-wrap items-center gap-1.5">
          <ListingPills listing={listing} />
        </span>
      </SettingsRow>
    )
  }

  return (
    <SettingsRow
      title="Agent directory"
      description={
        <>
          {status === "notOffered" ? "Not offered on this network." : explainer}
          {problem === undefined ?
            null :
            (
              <span role={problem.quiet ? undefined : "alert"} className={cn("block", !problem.quiet && "text-loss")}>
                {problem.text}
              </span>
            )}
        </>
      }
    >
      {status === "notOffered" ?
        null :
        (
          <Button variant="secondary" size="sm" loading={busy || status === "listing"} onClick={onList}>
            <Icon name="face-id" size={14} />List it
          </Button>
        )}
    </SettingsRow>
  )
}

/**
 * A listed agent on its public profile: its number in the agent directory (ERC-8004) and what that means, whether its
 * name vouches for the listing (ENSIP-25), the feedback it has had, and its token and registration file.
 */
export function Erc8004Card(
  { listing, reputation, className }: Readonly<{ listing: Erc8004ListingView; reputation: string; className?: string }>
) {
  return (
    <section
      data-slot="erc8004-card"
      aria-label="Agent directory"
      className={cn("grid gap-4 rounded-lg bg-white p-5 shadow-e2 sm:grid-cols-[auto_minmax(0,1fr)_auto]", className)}
    >
      <span className="grid size-12 place-items-center rounded-[14px] bg-blue-50 text-blue shadow-[inset_0_0_0_1px_var(--color-blue-100)]">
        <Icon name="book" size={22} />
      </span>
      <div className="grid min-w-0 content-center gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <b className="text-body font-semibold">Agent #{listing.agentId}</b>
          <ListingPills listing={listing} />
        </span>
        <span className="text-label-sm text-pretty text-g-500">
          Listed in ERC-8004, the open directory other apps and agents find it in. {reputation}.
        </span>
      </div>
      <span className="flex flex-wrap items-center gap-2 sm:justify-end">
        {listing.tokenHref === undefined ?
          null :
          (
            <a href={listing.tokenHref} target="_blank" rel="noreferrer" className={pill}>
              Token<Icon name="external" size={12} />
            </a>
          )}
        {listing.fileHref === undefined ?
          null :
          (
            <a href={listing.fileHref} target="_blank" rel="noreferrer" className={pill}>
              Registration file<Icon name="external" size={12} />
            </a>
          )}
      </span>
    </section>
  )
}

const pill =
  "inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-label font-medium text-ink shadow-[inset_0_0_0_1px_var(--color-g-200)] transition-colors duration-fast ease-brand hover:bg-g-50"

/** The new agent's review: List it in the agent directory (ERC-8004), off until ticked, with what that means under it. */
export function Erc8004Option(
  { checked, onCheckedChange, explainer, disabled = false }: Readonly<{
    checked: boolean
    onCheckedChange: (checked: boolean) => void
    explainer: ReactNode
    disabled?: boolean
  }>
) {
  const id = useId()
  return (
    <div data-slot="erc8004-option" className="flex items-start gap-3 rounded-lg bg-white px-[18px] py-3.5 shadow-e2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) =>
          onCheckedChange(next)}
        aria-describedby={`${id}-explainer`}
        className="mt-0.5"
      />
      <span className="grid gap-0.5">
        <label htmlFor={id} className="text-body-sm font-semibold">List it in the agent directory</label>
        <span id={`${id}-explainer`} className="text-label-sm text-pretty text-g-500">{explainer}</span>
      </span>
    </div>
  )
}
