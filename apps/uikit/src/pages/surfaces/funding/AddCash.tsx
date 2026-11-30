// Adding cash: the panel the Add cash dialog and sign-up's last step share (`features/funding/components/AddCashPanel.tsx`),
// paper money's test USDC (`components/TestMoney.tsx`), and sign-up's frame (`components/layout/OnboardingFrame.tsx`).
import { DepositArrivedCard } from "@bluechip/ui/bluechip/deposit-arrived-card"
import { DepositCard } from "@bluechip/ui/bluechip/deposit-card"
import { Logo } from "@bluechip/ui/bluechip/logo"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { ACCOUNT_ADDRESS, PAYMENT_REQUEST } from "../money/examples.ts"

const FLAT = "rounded-none bg-transparent p-0 shadow-none"

/** The account's address and QR code until cash lands, then the moment it arrived; test money on paper. */
export function AddCashPanel({ arrived = false, paper = false, flat = false, celebrate = false }: {
  readonly arrived?: boolean
  readonly paper?: boolean
  /** Inside a dialog: no card of its own around it. */
  readonly flat?: boolean
  readonly celebrate?: boolean
}) {
  const surface = flat ? { className: FLAT } : {}

  return (
    <div className="grid gap-3">
      {arrived ?
        <DepositArrivedCard amount={2000} celebrate={celebrate} {...surface} /> :
        <DepositCard address={ACCOUNT_ADDRESS} paymentRequest={PAYMENT_REQUEST} {...surface} />}
      {paper ? <TestMoney /> : null}
    </div>
  )
}

/** "Get test money", with what's left of today's allowance under it. Paper money only. */
function TestMoney() {
  return (
    <div>
      <Button variant="secondary" size="sm">
        <Icon name="play" size={14} />Get $1,000 test money
      </Button>
      <p className="mt-1.5 text-caption text-g-500">You can get $9,000 more today.</p>
    </div>
  )
}

const STEPS = ["Account", "Eligibility", "Add cash"] as const

/** Sign-up and sign-in: the lockup and setup progress, one centered column, and the eligibility fine print. */
export function OnboardingFrame({ phone, children }: { readonly phone: boolean; readonly children: ReactNode }) {
  const at = STEPS.length - 1

  return (
    <div className="flex min-h-[640px] flex-col bg-[radial-gradient(ellipse_70%_40%_at_50%_0%,var(--color-blue-50),transparent_70%),var(--color-canvas)]">
      <header className={cn("flex items-center justify-between gap-3", phone ? "px-4 py-3" : "px-7 py-4")}>
        <Logo />
        <ol className="flex flex-wrap items-center gap-1.5" aria-label="Setup progress">
          {STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={index === at ? "step" : undefined}
              className={cn(
                "inline-flex items-center gap-[7px] text-[12.5px] font-semibold whitespace-nowrap text-g-500",
                "[&+&]:before:mr-px [&+&]:before:h-0.5 [&+&]:before:w-4 [&+&]:before:rounded-[1px] [&+&]:before:bg-g-200",
                index === at && "text-ink",
                index !== at && phone && "gap-0 text-[0px]"
              )}
            >
              <i
                className={cn(
                  "grid size-5 place-items-center rounded-full bg-white text-[11px] not-italic shadow-[inset_0_0_0_1.5px_var(--color-g-200)]",
                  index === at && "text-blue shadow-[inset_0_0_0_1.5px_var(--color-blue),0_0_0_3px_rgba(42,91,255,.1)]",
                  index < at &&
                    "bg-[linear-gradient(180deg,var(--color-blue-hi),var(--color-blue))] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)]"
                )}
              >
                {index < at ? <Icon name="check" size={11} /> : index + 1}
              </i>
              {label}
            </li>
          ))}
        </ol>
      </header>
      <main className={cn("grid flex-1 content-start justify-items-center px-5 pb-10", phone ? "pt-6" : "pt-10")}>
        <div className="grid w-full max-w-[620px] justify-items-center gap-3.5 text-center">{children}</div>
      </main>
      <p className="px-5 pt-4 pb-5 text-center text-[12px] text-g-500">
        Not available to people in the United States. bluechip is not affiliated with Coinbase, Base or any token named
        BLUECHIP.
      </p>
    </div>
  )
}

/** Sign-up's last step: Add cash, then one way on to home, whether or not cash came yet. */
export function DepositStep({ phone, arrived = false }: { readonly phone: boolean; readonly arrived?: boolean }) {
  return (
    <OnboardingFrame phone={phone}>
      <div className="grid w-full gap-3.5 text-left">
        <h1 className={cn("leading-[1.12] font-semibold tracking-[-0.035em]", phone ? "text-2xl" : "text-[28px]")}>
          Add cash
        </h1>
        <p className="max-w-[42ch] text-[15px] text-g-600">
          Send USDC on Base to this address. It shows up here as soon as it lands, or add it later from home.
        </p>
        <AddCashPanel arrived={arrived} />
        <Button size="lg" className="justify-self-end">
          Go to home<Icon name="arrow-right" size={16} />
        </Button>
      </div>
    </OnboardingFrame>
  )
}
