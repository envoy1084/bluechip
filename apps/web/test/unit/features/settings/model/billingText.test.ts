import { Payment } from "@bluechip/domain/billing/Billing"
import { Conflict, InsufficientCash, Unavailable } from "@bluechip/domain/Errors"
import type { PaymentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import {
  checkoutProblem,
  checkoutRows,
  paymentLines,
  planChoice,
  planInForceText
} from "../../../../../src/features/settings/model/billingText.ts"

const at = (iso: string) => DateTime.makeUnsafe(iso)
const usdc = (amount: bigint) => Usdc.make(amount)

const FREE = { plan: "free", until: null, next: null } as const
const PLUS = { plan: "plus", until: at("2027-01-03T10:00:00Z"), next: null } as const
const PRO_THEN_PLUS = {
  plan: "pro",
  until: at("2027-01-03T10:00:00Z"),
  next: { plan: "plus", from: at("2027-01-03T10:00:00Z"), until: at("2027-02-03T10:00:00Z") }
} as const

describe("planInForceText", () => {
  it.each(
    [
      ["Free", FREE, "You're on Free."],
      [
        "a paid plan, nothing after",
        PLUS,
        "Plus runs until Sun 3 Jan, then you're back on Free unless you pay again. It doesn't renew by itself."
      ],
      ["a smaller plan queued", PRO_THEN_PLUS, "Pro runs until Sun 3 Jan, then Plus until Wed 3 Feb."]
    ] as const
  )("%s", (_name, billing, expected) => {
    assert.strictEqual(planInForceText(billing, "UTC"), expected)
  })
})

describe("planChoice", () => {
  it.each(
    [
      ["Free on Free", "free", FREE, { _tag: "Current" }],
      ["Plus on Free", "plus", FREE, { _tag: "Buy", plan: "plus", label: "Get Plus" }],
      ["Plus on Plus", "plus", PLUS, { _tag: "Buy", plan: "plus", label: "Add a month of Plus" }],
      ["Pro on Plus", "pro", PLUS, { _tag: "Buy", plan: "pro", label: "Upgrade to Pro" }],
      ["Free on Plus", "free", PLUS, {
        _tag: "Note",
        text: "You go back to Free when Plus ends, unless you pay again."
      }],
      [
        "Plus on Pro",
        "plus",
        { ...PRO_THEN_PLUS, next: null },
        { _tag: "Buy", plan: "plus", label: "Switch to Plus when Pro ends" }
      ],
      ["Plus on Pro, Plus queued", "plus", PRO_THEN_PLUS, {
        _tag: "Note",
        text: "Plus starts on Sun 3 Jan, when Pro ends."
      }]
    ] as const
  )("%s", (_name, plan, billing, expected) => {
    assert.deepStrictEqual(planChoice(plan, billing, "month", "UTC"), expected)
  })

  it("by the year, renewing says a year", () => {
    assert.deepStrictEqual(planChoice("plus", PLUS, "year", "UTC"), {
      _tag: "Buy",
      plan: "plus",
      label: "Add a year of Plus"
    })
  })
})

describe("checkoutRows", () => {
  const now = new Date("2026-12-16T10:00:00Z")

  it("an upgrade now, the unused plan credited", () => {
    assert.deepStrictEqual(
      checkoutRows(
        {
          plan: "pro",
          period: "month",
          price: usdc(29_000_000n),
          credit: usdc(4_500_000n),
          amount: usdc(24_500_000n),
          from: at("2026-12-16T10:00:00Z"),
          until: at("2027-01-16T10:00:00Z")
        },
        now,
        "UTC"
      ),
      [
        ["Pro for a month", "$29.00"],
        ["Your current plan's unused part", "−$4.50"],
        ["You pay now, in USDC", "$24.50"],
        ["Starts", "Now"],
        ["Runs until", "Sat 16 Jan"]
      ]
    )
  })

  it("a smaller plan after the current one: no credit, a start date", () => {
    assert.deepStrictEqual(
      checkoutRows(
        {
          plan: "plus",
          period: "year",
          price: usdc(90_000_000n),
          credit: usdc(0n),
          amount: usdc(90_000_000n),
          from: at("2027-01-03T10:00:00Z"),
          until: at("2028-01-03T10:00:00Z")
        },
        now,
        "UTC"
      ),
      [
        ["Plus for a year", "$90.00"],
        ["You pay now, in USDC", "$90.00"],
        ["Starts", "Sun 3 Jan"],
        ["Runs until", "Mon 3 Jan"]
      ]
    )
  })
})

describe("paymentLines", () => {
  it("a paid upgrade, its credit said", () => {
    const payment = new Payment({
      id: "payment_01kqpv00007008900000000001" as PaymentId,
      plan: "pro",
      period: "month",
      price: usdc(29_000_000n),
      credit: usdc(4_500_000n),
      amount: usdc(24_500_000n),
      from: at("2026-12-16T10:00:00Z"),
      until: at("2027-01-16T10:00:00Z"),
      status: "pending",
      createdAt: at("2026-12-16T10:00:00Z"),
      paidAt: null
    })

    assert.deepStrictEqual(paymentLines([payment], "UTC"), [{
      id: payment.id,
      title: "Pro for a month",
      amount: "$24.50",
      detail: "Wed 16 Dec to Sat 16 Jan, $4.50 credited",
      status: "pending",
      statusText: "On its way"
    }])
  })
})

describe("checkoutProblem", () => {
  it.each(
    [
      [
        "too little cash",
        new InsufficientCash({ available: 4_200_000n }),
        { text: "You have $4.20 in cash, less than this costs. Add cash, then try again.", addCash: true }
      ],
      [
        "a payment on its way",
        new Conflict({ reason: "paymentPending" }),
        { text: "A payment for your plan is already on its way. Try again once it lands.", addCash: false }
      ],
      [
        "a checkout already used",
        new Conflict({ reason: "requestIdReused" }),
        { text: "That checkout was already used. Choose the plan again to start a new one.", addCash: false }
      ],
      [
        "Base not answering",
        new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }),
        { text: "We couldn't reach Base just now. Nothing changed, so try again in a moment.", addCash: false }
      ],
      [
        "anything else",
        new Error("offline"),
        { text: "We couldn't prepare the payment. Check your connection and try again.", addCash: false }
      ]
    ] as const
  )("%s", (_name, error, expected) => {
    assert.deepStrictEqual(checkoutProblem(error), expected)
  })
})
