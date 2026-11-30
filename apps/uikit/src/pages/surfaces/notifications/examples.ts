// Example data for the notifications page, shaped as the web app's bell and settings show it. Every name, time and
// amount is an example.
import type { IconName } from "@bluechip/ui/icons/icon"
import type { IllustrationName } from "@bluechip/ui/illustrations/illustration"

export type Channel = "inApp" | "push" | "telegram"

export type NotificationAction = "review" | "pauseAll" | "cancelRecovery"

export interface NotificationExample {
  readonly id: string
  readonly icon: IconName
  readonly title: string
  readonly body: string
  readonly time: string
  readonly unread: boolean
  readonly security?: boolean
  readonly actions?: ReadonlyArray<NotificationAction>
}

/** The bell's list, today's then earlier (`notificationDays`), with times as `notificationTime` words them. */
export const DAYS: ReadonlyArray<
  { readonly title: "Today" | "Earlier"; readonly notifications: ReadonlyArray<NotificationExample> }
> = [
  {
    title: "Today",
    notifications: [
      {
        id: "n1",
        icon: "approvals",
        title: "Orbit needs your approval",
        body: "Buy $150.00 of Apple is over its largest trade of $100.",
        time: "Just now",
        unread: true,
        actions: ["review"]
      },
      {
        id: "n2",
        icon: "receipt",
        title: "A policy stopped Nimbus",
        body: "Buy $120.00 of Nvidia would put over 30% of your money in one stock.",
        time: "12 min ago",
        unread: true,
        actions: ["pauseAll"]
      },
      {
        id: "n3",
        icon: "shield",
        title: "Someone asked to recover your account",
        body: "Your recovery key asked to replace your passkeys. It can go through on Wed 2 Dec, 09:40.",
        time: "09:40",
        unread: true,
        security: true,
        actions: ["cancelRecovery"]
      },
      {
        id: "n4",
        icon: "receipt",
        title: "Bought $50.00 of Nvidia",
        body: "Nimbus bought 0.2756 shares at $181.42.",
        time: "08:05",
        unread: false
      }
    ]
  },
  {
    title: "Earlier",
    notifications: [
      {
        id: "n5",
        icon: "wallet",
        title: "Cash arrived",
        body: "$500.00 of USDC reached your account.",
        time: "Yesterday, 18:20",
        unread: false
      },
      {
        id: "n6",
        icon: "agents",
        title: "Nimbus's session ends in 7 days",
        body: "Renew it with Face ID to keep it trading.",
        time: "Tue 24 Nov, 09:00",
        unread: false
      }
    ]
  }
]

export const ACTION_LABELS: Readonly<
  Record<NotificationAction, { readonly idle: string; readonly done: string; readonly icon: IconName }>
> = {
  review: { idle: "Review", done: "Reviewed", icon: "approvals" },
  pauseAll: { idle: "Pause all agents", done: "Every agent is paused", icon: "pause" },
  cancelRecovery: { idle: "Cancel recovery", done: "Recovery cancelled", icon: "stop" }
}

export const CHANNEL_LABELS: Readonly<Record<Channel, string>> = { inApp: "In app", push: "Push", telegram: "Telegram" }

export interface KindExample {
  readonly label: string
  readonly description: string
  /** The channels it may use; In app is always on. */
  readonly channels: ReadonlyArray<Channel>
  /** What's on now. */
  readonly on: ReadonlyArray<Channel>
  readonly locked?: boolean
  /** It can wait for the morning digest, and does now. */
  readonly digest?: boolean
}

const EVERYWHERE: ReadonlyArray<Channel> = ["inApp", "push", "telegram"]

/** The settings page's sections, from the domain's `KINDS` (a few of each). */
export const SECTIONS: ReadonlyArray<{
  readonly title: string
  readonly description: string
  readonly illustration: IllustrationName
  readonly kinds: ReadonlyArray<KindExample>
}> = [
  {
    title: "Trades",
    description: "Approvals, trades done and the ones a policy stopped.",
    illustration: "certificate",
    kinds: [
      {
        label: "An agent needs your approval",
        description: "A trade over an agent's largest trade, or one an automation asks you about.",
        channels: EVERYWHERE,
        on: EVERYWHERE
      },
      {
        label: "A policy stopped a trade",
        description: "Which policy refused it, and why.",
        channels: EVERYWHERE,
        on: ["inApp", "telegram"]
      },
      {
        label: "Trades done",
        description: "Each buy and sell your agents, the assistant and Telegram make, filled or failed.",
        channels: EVERYWHERE,
        on: ["inApp", "telegram"],
        digest: false
      }
    ]
  },
  {
    title: "Automations",
    description: "Runs, and the judgments that held one back.",
    illustration: "bolt",
    kinds: [
      {
        label: "An automation ran",
        description: "What fired it and what it did.",
        channels: EVERYWHERE,
        on: ["inApp", "telegram"],
        digest: true
      }
    ]
  },
  {
    title: "Security",
    description: "Always on, on every channel, through quiet hours.",
    illustration: "shield",
    kinds: [
      {
        label: "A new passkey",
        description: "Always on, on every channel.",
        channels: EVERYWHERE,
        on: EVERYWHERE,
        locked: true
      },
      {
        label: "Someone asked to recover your account",
        description: "Always on, on every channel.",
        channels: EVERYWHERE,
        on: EVERYWHERE,
        locked: true
      }
    ]
  },
  {
    title: "Daily digest",
    description: "What the digest held back, in one message each morning.",
    illustration: "sun",
    kinds: [
      {
        label: "Daily digest",
        description: "One message each morning at 08:00 in your time zone, with everything you held for it.",
        channels: ["inApp", "telegram"],
        on: ["inApp", "telegram"]
      }
    ]
  }
]
