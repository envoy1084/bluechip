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
      {listing.ensip25 ? <StatusPill tone="positive" icon="check">Verified with ENSIP-25</StatusPill> : null}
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
        title="ERC-8004"
        description={
          <span className="grid gap-1.5">
            <span>Listed on ERC-8004 as agent #{listing.agentId}</span>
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
      title="ERC-8004"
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
            <Icon name="face-id" size={14} />List on ERC-8004
          </Button>
        )}
    </SettingsRow>
  )
}

/** A listed agent on its public profile: its id in the registry, its state, links, and the feedback it has had. */
export function Erc8004Card(
  { listing, reputation, className }: Readonly<{ listing: Erc8004ListingView; reputation: string; className?: string }>
) {
  return (
    <section
      data-slot="erc8004-card"
      aria-label="ERC-8004"
      className={cn("grid gap-2.5 rounded-lg bg-white p-5 shadow-e2", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-body-sm font-semibold">On ERC-8004 as agent #{listing.agentId}</b>
        <ListingPills listing={listing} />
      </div>
      <p className="text-label text-g-600">{reputation}</p>
      <span className="text-label">
        <ListingLinks listing={listing} />
      </span>
    </section>
  )
}

/** The new agent's review: Also list it on ERC-8004, off until ticked, with what that means under it. */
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
        <label htmlFor={id} className="text-body-sm font-semibold">Also list it on ERC-8004</label>
        <span id={`${id}-explainer`} className="text-label-sm text-pretty text-g-500">{explainer}</span>
      </span>
    </div>
  )
}
