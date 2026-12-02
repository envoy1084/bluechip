import type { ChannelLinkId, PushSubscriptionId } from "@bluechip/domain/Ids"
import type { Channel, NotificationKind } from "@bluechip/domain/notifications/Notification"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import {
  BluechipApiClient,
  channelsReactivityKey,
  liveReactivityKey,
  notificationsReactivityKey
} from "../../../lib/api/client.ts"

export const notificationKeys = [notificationsReactivityKey, liveReactivityKey]

/** How many notifications the bell's list shows. */
const bellPageSize = 20

/** The latest notifications, newest first. */
export const notificationsAtom = BluechipApiClient.query("notifications", "list", {
  query: { pageSize: bellPageSize },
  reactivityKeys: notificationKeys
})

/** How many notifications you haven't read, for the bell's badge. */
export const unreadCountAtom = BluechipApiClient.query("notifications", "unreadCount", {
  reactivityKeys: notificationKeys
})

export const readNotificationAtom = BluechipApiClient.mutation("notifications", "read")

export const readAllNotificationsAtom = BluechipApiClient.mutation("notifications", "readAll")

/** Where each kind goes, and quiet hours. */
export const notificationSettingsAtom = BluechipApiClient.query("notifications", "settings", {
  reactivityKeys: [notificationsReactivityKey]
})

// Rows that save side by side each get an atom of their own: a mutation atom runs one call at a time, and a second
// call interrupts the first, whose caller is then answered with the second's result.

/** Where one kind goes, saved; one atom per kind, so its rows show the same save under way. */
export const setRuleAtom = Atom.family((kind: NotificationKind) =>
  BluechipApiClient.runtime.fn(
    Effect.fnUntraced(function*(rule: { readonly channels: ReadonlyArray<Channel>; readonly digest: boolean }) {
      const client = yield* BluechipApiClient
      return yield* client.notifications.setRule({ params: { kind }, payload: rule })
    }),
    { reactivityKeys: notificationKeys }
  )
)

export const setQuietHoursAtom = BluechipApiClient.mutation("notifications", "setQuietHours")

export const channelKeys = [channelsReactivityKey, liveReactivityKey]

/** Chats linked to the account. */
export const channelLinksAtom = BluechipApiClient.query("channels", "links", { reactivityKeys: channelKeys })

/** A one-time code to link a chat. */
export const linkCodeAtom = BluechipApiClient.mutation("channels", "linkCode")

/** Unlinks one chat. */
export const unlinkAtom = Atom.family((id: ChannelLinkId) =>
  BluechipApiClient.runtime.fn(
    Effect.fnUntraced(function*() {
      const client = yield* BluechipApiClient
      yield* client.channels.unlink({ params: { id } })
    }),
    { reactivityKeys: channelKeys }
  )
)

export const pushKeys = ["push"]

/** The server's VAPID public key (`null` when push isn't set up), and the devices that opted in. */
export const pushKeyAtom = BluechipApiClient.query("push", "key", {})

export const pushDevicesAtom = BluechipApiClient.query("push", "devices", { reactivityKeys: pushKeys })

export const subscribePushAtom = BluechipApiClient.mutation("push", "subscribe")

/** Turns push off for this device. */
export const unsubscribePushAtom = BluechipApiClient.mutation("push", "unsubscribe")

/** Removes another device's push, one atom per device. */
export const removePushDeviceAtom = Atom.family((id: PushSubscriptionId) =>
  BluechipApiClient.runtime.fn(
    Effect.fnUntraced(function*() {
      const client = yield* BluechipApiClient
      yield* client.push.unsubscribe({ params: { id } })
    }),
    { reactivityKeys: pushKeys }
  )
)
