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
        body:
          "Buy $150.00 of Apple. Over its $100 limit, so it needs your approval. Approve or decline it with Face ID.",
        time: "Just now",
        unread: true,
        actions: ["review"]
      },
      {
        id: "n2",
        icon: "receipt",
        title: "A rule stopped Nimbus",
        body: "Buy $120.00 of Nvidia. Blocked by Max in one stock. It would put over 30% of your money in Nvidia.",
        time: "12 min ago",
        unread: true,
        actions: ["pauseAll"]
      },
      {
        id: "n3",
        icon: "shield",
        title: "Someone asked to recover your account",
        body:
          "Your recovery key asked to replace your passkeys with a new one. It can happen from Wed 2 Dec, 09:40 UTC. If this wasn't you, cancel it now.",
        time: "09:40",
        unread: true,
        security: true,
        actions: ["cancelRecovery"]
      },
      {
        id: "n4",
        icon: "receipt",
        title: "Nimbus bought $50.00 of Nvidia",
        body: "Filled at $181.42 a share: 0.2756 for $50.00.",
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
        title: "$500.00 of USDC arrived",
        body: "It's in your account, ready to trade.",
        time: "Yesterday, 18:20",
        unread: false
      },
      {
        id: "n6",
        icon: "agents",
        title: "Nimbus stops in a week",
        body: "It stops trading on 1 Dec unless you renew it with Face ID.",
        time: "Tue 24 Nov, 09:00",
        unread: false
      },
      {
        id: "n7",
        icon: "wallet",
        title: "Plus ends in a week",
        body:
          "It runs until 31 Dec, then you're back on Free, where automations run at most hourly. On 30 Jan, chats older than 90 days and all but 100 memories are deleted unless you pay again.",
        time: "Tue 24 Nov, 08:00",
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
  /** It can wait for the daily digest (`digestable`), and whether it does now. */
  readonly digest?: boolean
}

const EVERYWHERE: ReadonlyArray<Channel> = ["inApp", "push", "telegram"]

/**
 * The settings page's sections, from the domain's `KINDS` (a few of each). Security is locked, so its card lists
 * nothing; the digest's card lists the digest itself, then each kind that may wait for it.
 */
export const SECTIONS: ReadonlyArray<{
  readonly group: "trades" | "agents" | "automations" | "money" | "security" | "digest"
  readonly title: string
  readonly description: string
  readonly illustration: IllustrationName
  readonly kinds: ReadonlyArray<KindExample>
}> = [
  {
    group: "trades",
    title: "Trades",
    description: "Approvals, fills and blocked trades.",
    illustration: "certificate",
    kinds: [
      {
        label: "An agent needs your approval",
        description: "A trade too big for it, or one an automation asks about.",
        channels: EVERYWHERE,
        on: EVERYWHERE
      },
      {
        label: "A rule stopped a trade",
        description: "Which rule refused it, and why.",
        channels: EVERYWHERE,
        on: ["inApp", "telegram"]
      },
      {
        label: "Trades done",
        description: "Every buy and sell, filled or failed.",
        channels: EVERYWHERE,
        on: ["inApp", "telegram"],
        digest: false
      }
    ]
  },
  {
    group: "agents",
    title: "Agents",
    description: "Pauses, renewals and sessions ending.",
    illustration: "butterfly",
    kinds: [
      {
        label: "An agent was paused",
        description: "From any device, the assistant or Telegram.",
        channels: EVERYWHERE,
        on: EVERYWHERE
      },
      {
        label: "An agent was renewed",
        description: "Its rules hold for another 90 days.",
        channels: EVERYWHERE,
        on: ["inApp"],
        digest: true
      }
    ]
  },
  {
    group: "automations",
    title: "Automations",
    description: "Runs, and the ones held back.",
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
    group: "money",
    title: "Money",
    description: "Cash arriving and withdrawals.",
    illustration: "wallet",
    kinds: [
      {
        label: "Cash arrived",
        description: "USDC or ETH sent to your account.",
        channels: EVERYWHERE,
        on: EVERYWHERE
      },
      {
        label: "Withdrawals",
        description: "When a withdrawal lands, or fails.",
        channels: EVERYWHERE,
        on: ["inApp", "push"]
      }
    ]
  },
  {
    group: "security",
    title: "Security",
    description: "Always on, on every channel, through quiet hours.",
    illustration: "shield",
    kinds: []
  },
  {
    group: "digest",
    title: "Daily digest",
    description: "One morning message. What you add here waits for it.",
    illustration: "sun",
    kinds: [
      {
        label: "Daily digest",
        description: "One message each morning at 08:00, your time.",
        channels: ["inApp", "telegram"],
        on: ["inApp", "telegram"]
      }
    ]
  }
]
