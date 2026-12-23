// Adding cash: the Add cash dialog's panel (`features/funding/components/AddCashPanel.tsx`) with paper money's test
// USDC (`components/TestMoney.tsx`), and the dialog every Add cash button opens.
import { DepositArrivedCard } from "@bluechip/ui/bluechip/deposit-arrived-card"
import { DepositCard } from "@bluechip/ui/bluechip/deposit-card"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { ACCOUNT_ADDRESS, PAYMENT_REQUEST } from "../money/examples.ts"
import { opens } from "../money/opens.ts"

const FLAT = "rounded-none bg-transparent p-0 shadow-none"
const TEST_MONEY = 1000
const DAILY_TEST_MONEY = 10_000

export const ADD_CASH_LEAD = "Send USDC on Base to your bluechip account. It shows up here as soon as it lands."

/**
 * The account's address and QR code (with a way to claim a name to share instead) until cash lands, then the moment it
 * arrived; test money on paper.
 */
export function AddCashPanel({ paper = false, flat = false }: {
  readonly paper?: boolean
  /** Inside a dialog: no card of its own around it. */
  readonly flat?: boolean
}) {
  const [landed, setLanded] = useState<number | null>(null)
  const [taken, setTaken] = useState(0)
  const surface = flat ? { className: FLAT } : {}

  return (
    <div className="grid gap-3">
      {landed === null ?
        (
          <DepositCard
            address={ACCOUNT_ADDRESS}
            paymentRequest={PAYMENT_REQUEST}
            footer={
              // Your name opens in place of Add cash, never on top of it.


                <button
                  type="button"
                  onClick={opens("Your name")}
                  className="cursor-pointer justify-self-start text-label font-medium text-blue hover:underline"
                >
                  Claim a name to share instead
                </button>

            }
            {...surface}
          />
        ) :
        <DepositArrivedCard key={taken} amount={landed} celebrate {...surface} />}
      {paper ?
        (
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={taken >= DAILY_TEST_MONEY}
              onClick={() => {
                setTaken(taken + TEST_MONEY)
                setLanded(TEST_MONEY)
              }}
            >
              <Icon name="play" size={14} />Get ${TEST_MONEY.toLocaleString("en-US")} test money
            </Button>
            {/* Said only when there's news: it's on its way, or today's is used up. */}
            <p className="mt-1.5 text-caption text-g-500 empty:mt-0" aria-live="polite">
              {taken >= DAILY_TEST_MONEY ?
                `You've had today's $${DAILY_TEST_MONEY.toLocaleString("en-US")} of test money. More at 01:00.` :
                taken === 0 ?
                "" :
                `$${TEST_MONEY.toLocaleString("en-US")} is on its way.`}
            </p>
          </div>
        ) :
        null}
    </div>
  )
}

/** The Add cash dialog every signed-in page opens. */
export function AddCashDialog({ open, onOpenChange, paper = false }: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly paper?: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Add cash</DialogTitle>
          <DialogDescription>{ADD_CASH_LEAD}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <AddCashPanel paper={paper} flat />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

/** An Add cash button with its dialog. */
export function AddCashButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} />Add cash
      </Button>
      <AddCashDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
