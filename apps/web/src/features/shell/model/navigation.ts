import type { IconName } from "@bluechip/ui/icons/icon"
import type { HotkeyChord, HotkeySequence } from "@tanstack/react-hotkeys"

/** A page of the signed-in app, as the sidebar and the command palette list it. */
export interface Page {
  readonly to:
    | "/home"
    | "/chat/{-$conversationId}"
    | "/portfolio"
    | "/stocks"
    | "/agents"
    | "/automations"
    | "/activity"
    | "/approvals"
    | "/settings"
  readonly label: string
  readonly icon: IconName
  /** Keys pressed one after the other, anywhere outside a text field, that go to the page. */
  readonly hotkey?: HotkeySequence
}

export const PAGES: ReadonlyArray<Page> = [
  { to: "/home", label: "Home", icon: "home" },
  { to: "/chat/{-$conversationId}", label: "Chat", icon: "chat" },
  { to: "/portfolio", label: "Portfolio", icon: "portfolio", hotkey: ["G", "P"] },
  { to: "/stocks", label: "Stocks", icon: "stocks", hotkey: ["G", "S"] },
  { to: "/agents", label: "Agents", icon: "agents", hotkey: ["G", "A"] },
  { to: "/automations", label: "Automations", icon: "zap" },
  { to: "/activity", label: "Activity", icon: "activity" },
  { to: "/approvals", label: "Approvals", icon: "approvals" },
  { to: "/settings", label: "Settings", icon: "settings" }
]

/** Opens and closes the command palette, even while typing. */
export const PALETTE_HOTKEY: HotkeyChord = "Mod+K"
