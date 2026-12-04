import { type ReactNode, useId } from "react"
import { Alert, AlertDescription } from "../components/alert.tsx"
import { Checkbox } from "../components/checkbox.tsx"
import { Input } from "../components/input.tsx"
import { Spinner } from "../components/spinner.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { shortAddress } from "./address-chip.tsx"
import { EnsName } from "./ens-name.tsx"
import { NameAvatar } from "./name-avatar.tsx"

/**
 * Where what's typed stands: nothing yet, an address, something that's neither (`invalid`, with `problem`), a name
 * being looked up, a name resolved (a bluechip account, a Base address, one address for every network, or only an
 * Ethereum address), a name with no address, or names that couldn't be looked up.
 */
export type RecipientStatus =
  | "empty"
  | "address"
  | "invalid"
  | "resolving"
  | "bluechip"
  | "base"
  | "anyChain"
  | "ethereumOnly"
  | "noAddress"
  | "unavailable"

export interface RecipientFieldProps {
  readonly value: string
  readonly onValueChange: (value: string) => void
  readonly onBlur?: () => void
  readonly status: RecipientStatus
  /** The name being looked up or resolved, as it will be sent to: `bob.bchip.eth`. */
  readonly name?: string
  /** The address a resolved name sends to. */
  readonly address?: string
  /** A resolved name's own avatar, tried before its address's butterfly. */
  readonly avatar?: string | undefined
  /** Why what's typed can't be used, for `invalid`. */
  readonly problem?: ReactNode
  /** For `ethereumOnly`: whether you said you're sure it receives on Base. */
  readonly acknowledged?: boolean
  readonly onAcknowledgedChange?: (acknowledged: boolean) => void
  /** Defaults to "To". */
  readonly label?: string
  readonly disabled?: boolean
  readonly className?: string
}

const HINT = "Only send to addresses that take USDC on Base."

/** Where a name resolved to: its avatar (or its address's butterfly) and its name, the address on hover. */
function Resolved(
  { name, address, avatar }: Readonly<{ name: string | undefined; address: string; avatar: string | undefined }>
) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white py-0.5 pr-2.5 pl-0.5 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
      <NameAvatar address={address} src={avatar} size="sm" />
      {name === undefined ?
        <span title={address} className="font-mono text-[12px] text-ink">{shortAddress(address)}</span> :
        <EnsName name={name} address={address} className="text-[12.5px] font-medium text-ink" />}
      <Icon name="check-circle" size={12} className="shrink-0 text-gain" />
    </span>
  )
}

/** The line under the field: what the name resolved to, or what to know before sending. */
function Note(
  { status, name, address, avatar, problem }: Readonly<{
    status: RecipientStatus
    name: string | undefined
    address: string | undefined
    avatar: string | undefined
    problem: ReactNode
  }>
) {
  switch (status) {
    case "empty":
    case "address":
      return <span className="text-g-500">{HINT}</span>
    case "invalid":
      return <span className="text-loss">{problem}</span>
    case "resolving":
      return (
        <span className="flex min-w-0 items-center gap-1.5 text-g-500">
          <Spinner size={12} />
          <span className="shrink-0">Looking up</span>
          {name === undefined ? null : <EnsName name={name} />}
        </span>
      )
    case "bluechip":
    case "base":
    case "anyChain":
    case "ethereumOnly":
      return address === undefined ? null : <Resolved name={name} address={address} avatar={avatar} />
    case "noAddress":
      return <span className="text-loss">This name has no address.</span>
    case "unavailable":
      return <span className="text-loss">We couldn't look up that name just now. Try again, or use an address.</span>
  }
}

/**
 * Who to send to on Base: an address, or a name (a bare handle is under bchip.eth), looked up as you type. Shows the
 * address a name resolves to, shortened, and whether it's a bluechip account; a name with only an Ethereum address
 * needs you to tick that you're sure before it can be sent to. Presentational: the screen looks the name up.
 */
export function RecipientField(
  {
    value,
    onValueChange,
    onBlur,
    status,
    name,
    address,
    avatar,
    problem,
    acknowledged = false,
    onAcknowledgedChange,
    label = "To",
    disabled = false,
    className
  }: RecipientFieldProps
) {
  const id = useId()
  const noteId = `${id}-note`
  const refused = status === "invalid" || status === "noAddress"

  return (
    <div data-slot="recipient-field" data-status={status} className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-[13.5px] font-medium">{label}</label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onBlur={onBlur}
        placeholder="0x… or a name like bob.bchip.eth"
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
        disabled={disabled}
        aria-invalid={refused || undefined}
        aria-describedby={noteId}
        className={cn(value.startsWith("0x") && "font-mono")}
      />
      <span id={noteId} aria-live="polite" className="block min-w-0 text-caption">
        <Note status={status} name={name} address={address} avatar={avatar} problem={problem} />
      </span>
      {status === "ethereumOnly" ?
        (
          <Alert variant="warning">
            <AlertDescription className="grid gap-2.5">
              This name only lists an Ethereum address. Send on Base only if you know it receives there.
              <label htmlFor={`${id}-sure`} className="flex items-center gap-2 font-medium text-ink">
                <Checkbox
                  id={`${id}-sure`}
                  checked={acknowledged}
                  disabled={disabled}
                  onCheckedChange={(checked) => onAcknowledgedChange?.(checked)}
                />
                I know it receives on Base
              </label>
            </AlertDescription>
          </Alert>
        ) :
        null}
    </div>
  )
}
