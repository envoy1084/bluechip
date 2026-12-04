/**
 * The assistant's cards and bluechip's notifications as chat messages: Markdown and the actions under it. Tools keep
 * their risk levels in a chat: a configure card asks for Confirm or Cancel, and a card that needs your passkey (a
 * trade for your Face ID, a draft agent, a change of rules) only links into the app, because nothing is signed in a
 * chat. Names and sentences people or the model wrote are escaped, so they read as written.
 *
 * @since 0.0.0
 */
import type { Card } from "../assistant/Card.ts"
import { describeDecision, describeLeg } from "../intents/Describe.ts"
import type { StockSymbol } from "../market/Market.ts"
import { actionsOf } from "../notifications/Actions.ts"
import { APPROVALS_LINK } from "../notifications/Drafts.ts"
import type { Notification } from "../notifications/Notification.ts"
import { withdrawalLink } from "../portfolio/Transfer.ts"
import { usd } from "../tools/Words.ts"

/**
 * What a chat message offers under its text: Confirm and Cancel for a card that waits for you, a link to a page
 * of the app (a path, made absolute by the server), or a notification's own action (pause every agent, cancel a
 * recovery).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type ChatAction =
  | { readonly _tag: "Answer"; readonly cardId: string }
  | { readonly _tag: "Open"; readonly label: string; readonly path: string }
  | { readonly _tag: "PauseAll" }
  | { readonly _tag: "CancelRecovery" }

/**
 * One chat message: its Markdown and what it offers.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface ChatReply {
  readonly markdown: string
  readonly actions: ReadonlyArray<ChatAction>
}

const reply = (markdown: string, ...actions: ReadonlyArray<ChatAction>): ChatReply => ({ markdown, actions })

/**
 * Text as Markdown that reads exactly as written: the characters that would start emphasis, code, a link, a table
 * or raw HTML are escaped. (Telegram's adapter escapes math and marks itself.)
 *
 * **Example** (An agent's name with underscores)
 *
 * ```ts import.meta.vitest
 * import { escapeMarkdown } from "@bluechip/domain/channels/ChatCards"
 *
 * escapeMarkdown("dip_buyer *2*") // => "dip\\_buyer \\*2\\*"
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.0
 */
export const escapeMarkdown = (text: string): string => text.replace(/[\\`*_~[\]<>|]/g, "\\$&")

const open = (label: string, path: string): ChatAction => ({ _tag: "Open", label, path })

const quoted = (text: string) => `"${escapeMarkdown(text)}"`

/**
 * A card as a chat message, `undefined` for cards a chat doesn't show: a trade that needs nothing from you (the
 * assistant's answer says how it went, so the chat doesn't say it twice) and research without sources.
 * `conversationPath` is the conversation in the app, where a card that needs your passkey waits with its Face ID
 * button.
 *
 * **Example** (A pause that waits for you)
 *
 * ```ts import.meta.vitest
 * import { chatCard } from "@bluechip/domain/channels/ChatCards"
 *
 * chatCard(
 *   { _tag: "AgentControl", id: "card_01", action: "pause", agentId: "agent_01", agentName: "Tech picker", status: "pending", agents: [] } as never,
 *   { stock: () => "", conversationPath: "/chat/conversation_01" }
 * )
 * // => { markdown: "Pause **Tech picker**? It stops trading until you resume it.", actions: [{ _tag: "Answer", cardId: "card_01" }] }
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.0
 */
export const chatCard = (
  card: Card,
  context: { readonly stock: (symbol: StockSymbol) => string; readonly conversationPath: string }
): ChatReply | undefined => {
  const answer: ChatAction = { _tag: "Answer", cardId: card.id }
  const inApp = open("Open in bluechip", context.conversationPath)

  switch (card._tag) {
    case "Trade": {
      const { intent } = card
      if (intent.status !== "needsApproval") return undefined
      const decided = intent.decision === null ? "It needs your approval." : describeDecision(intent.decision)
      return reply(
        `**${describeLeg(intent.leg, context.stock)}**\n${decided} Nothing is sent until you approve it with Face ID.`,
        open("Approve in bluechip", APPROVALS_LINK)
      )
    }
    case "Approval": {
      const legs = [card.intent, ...card.request.together.map((other) => other.intent)].map((intent) =>
        describeLeg(intent.leg, context.stock)
      )
      return legs.length === 1 ?
        reply(
          `**${legs[0]}**\nReady for your Face ID. Nothing is sent until you approve it in bluechip.`,
          inApp
        ) :
        reply(
          `**${legs.length} trades, one Face ID**\n${legs.map((leg) => `- ${leg}`).join("\n")}\nThey go together, ` +
            "all or nothing, once you approve them in bluechip.",
          inApp
        )
    }
    case "DraftAgent": {
      const name = escapeMarkdown(card.agent.name)
      const automations = card.automations ?? []
      const comes = automations.length === 0 ?
        "" :
        `\n\nIt comes with ${automations.length === 1 ? "an automation" : `${automations.length} automations`}, ` +
        `kept or left out in bluechip before you lock it:\n${
          automations.map((automation) => `- ${escapeMarkdown(automation.sentence)}`).join("\n")
        }`
      return reply(`**${name}** is drafted. It trades only once you lock it with Face ID in bluechip.${comes}`, inApp)
    }
    case "PolicyChange": {
      const name = escapeMarkdown(card.agent.name)
      return card.request === null ?
        reply(`The draft **${name}** was removed.`) :
        reply(`Ready to ${card.action} **${name}**. It happens once you approve it with Face ID in bluechip.`, inApp)
    }
    case "AgentControl": {
      if (card.status !== "pending") return reply(controlResult(card))
      const name = escapeMarkdown(card.agentName ?? "the agent")
      const asked = card.action === "pauseAll" ?
        "Pause every agent? They stop trading until you resume them." :
        card.action === "remove" ?
        `Remove the draft **${name}**? It was never live.` :
        card.action === "pause" ?
        `Pause **${name}**? It stops trading until you resume it.` :
        `Resume **${name}**? It trades again inside its rules.`
      return reply(asked, answer)
    }
    case "SaveTemplate":
      return card.status === "pending" ?
        reply(`Save ${quoted(card.name)} as a template?`, answer) :
        reply(card.status === "applied" ? `Saved the template ${quoted(card.name)}.` : "Not saved.")
    case "Automation": {
      const sentence = escapeMarkdown(card.description.sentence)
      return card.status === "pending" ?
        reply(
          `**${card.action === "create" ? "Create this automation?" : "Change the automation?"}**\n${sentence}`,
          answer
        ) :
        reply(card.status === "applied" ? `Saved: ${sentence}` : "Not saved.")
    }
    case "AutomationControl": {
      const name = escapeMarkdown(card.automationName)
      return card.status === "pending" ?
        reply(`${card.action === "pause" ? "Pause" : "Resume"} **${name}**?`, answer) :
        reply(
          card.status === "applied" ?
            `${name} is ${card.action === "pause" ? "paused" : "running again"}.` :
            "Nothing changed."
        )
    }
    case "Memory":
      if (card.action === "confirm") {
        return card.status === "pending" ?
          reply(`Remember this? ${quoted(card.memory.text)}`, answer) :
          reply(card.status === "applied" ? `Remembered: ${quoted(card.memory.text)}` : "Not kept.")
      }
      return reply(`${card.action === "saved" ? "Remembered" : "Forgotten"}: ${quoted(card.memory.text)}`)
    case "Withdrawal": {
      const to = escapeMarkdown(card.recipient.name)
      const warning = card.recipient.source === "ethereumOnly" ?
        "\nThis name lists only an Ethereum address: check it receives on Base before you send." :
        ""
      return reply(
        `**Send ${
          usd(card.amount)
        } of USDC to ${to}**${warning}\nNothing is sent until you approve it with Face ID in ` +
          "bluechip.",
        open("Review in bluechip", withdrawalLink(card.recipient.name, card.amount))
      )
    }
    case "Research":
      return card.citations.length === 0 ?
        undefined :
        reply(
          [
            "**Sources**",
            ...card.citations.map((citation) => `- [${escapeMarkdown(citation.title)}](${citation.url})`)
          ].join("\n")
        )
    case "Error":
      return reply(card.message)
  }
}

const controlResult = (card: Extract<Card, { readonly _tag: "AgentControl" }>): string => {
  if (card.status === "dismissed") return "Nothing changed."
  if (card.action === "pauseAll") return "Every agent is paused."
  if (card.action === "remove") return `The draft ${escapeMarkdown(card.agentName ?? "agent")} is removed.`
  return `${escapeMarkdown(card.agentName ?? "The agent")} is ${card.action === "pause" ? "paused" : "running again"}.`
}

/**
 * A notification as a chat message: its title in bold, then its sentence, or one line per item for a notification of
 * several (the daily digest); a button to the exact page it is about (Approve in bluechip for an approval), and its
 * own actions (Pause all agents, Cancel recovery).
 *
 * **Example** (A trade waiting for your approval)
 *
 * ```ts import.meta.vitest
 * import { chatNotification } from "@bluechip/domain/channels/ChatCards"
 *
 * chatNotification({ kind: "approvalNeeded", title: "Tech picker needs your approval", body: "Buy $150.00 of NVIDIA.", link: "/approvals" } as never)
 * // => { markdown: "**Tech picker needs your approval**\nBuy $150.00 of NVIDIA.", actions: [{ _tag: "Open", label: "Approve in bluechip", path: "/approvals" }] }
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.0
 */
export const chatNotification = (
  notification: Pick<Notification, "kind" | "title" | "body" | "link">
): ChatReply => {
  const lines = notification.body.split("\n").map(escapeMarkdown)
  const markdown = [
    `**${escapeMarkdown(notification.title)}**`,
    ...(lines.length === 1 ? lines : lines.map((line) => `- ${line}`))
  ].join("\n")
  // Review is the link itself ("Approve in bluechip"): a chat never signs.
  const own = actionsOf(notification.kind).flatMap((action): Array<ChatAction> =>
    action === "pauseAll" ? [{ _tag: "PauseAll" }] : action === "cancelRecovery" ? [{ _tag: "CancelRecovery" }] : []
  )
  if (notification.link === null) return reply(markdown, ...own)
  const label = notification.link === APPROVALS_LINK ? "Approve in bluechip" : "Open in bluechip"
  return reply(markdown, open(label, notification.link), ...own)
}
