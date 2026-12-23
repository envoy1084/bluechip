// Every page of the kit, in the sidebar's order: its route, its name, and the components it shows (what the search
// finds, each linking to its section's anchor, `#` + the component's name in kebab case). The web app is the source
// of truth: each surface page shows the components its feature's screens are built from, each with its states.
import type { IconName } from "@bluechip/ui/icons/icon"

/** One page of the kit. */
export interface KitPageEntry {
  readonly to: string
  readonly label: string
  readonly icon: IconName
  /** The components it shows, by the name their section carries. */
  readonly components: ReadonlyArray<string>
}

/** A group of pages in the sidebar. */
export interface KitGroup {
  readonly label: string
  readonly pages: ReadonlyArray<KitPageEntry>
}

export const KIT: ReadonlyArray<KitGroup> = [
  {
    label: "Brand",
    pages: [
      {
        to: "/brand/logo",
        label: "Logo",
        icon: "star",
        components: ["App icon", "Partner logos", "Logo", "Logo mark", "Clear space", "Do and don't"]
      },
      {
        to: "/brand/voice",
        label: "Voice",
        icon: "text",
        components: ["Principles", "Tone by moment", "Word list", "Legal lines", "Banned words", "Rewrites", "Patterns"]
      }
    ]
  },
  {
    label: "Foundations",
    pages: [
      {
        to: "/foundations/colour",
        label: "Colour",
        icon: "palette",
        components: ["Brand", "Neutrals", "Meaning", "Chart series", "Tickers"]
      },
      { to: "/foundations/type", label: "Type", icon: "text", components: ["Type scale", "Numbers"] },
      {
        to: "/foundations/space",
        label: "Space and depth",
        icon: "layers",
        components: ["Spacing", "Radius", "Elevation", "Surfaces", "Focus ring"]
      },
      { to: "/foundations/icons", label: "Icons", icon: "grid", components: ["Icon"] },
      {
        to: "/foundations/motion",
        label: "Motion",
        icon: "play",
        components: [
          "Reduced motion",
          "Easing",
          "Number roll",
          "Text morph",
          "Scramble",
          "Seal",
          "Avatar reveal",
          "Moment sweep",
          "Confetti",
          "Haptics",
          "Halftone",
          "Dot grid"
        ]
      },
      {
        to: "/foundations/illustrations",
        label: "Illustrations",
        icon: "image",
        components: ["Illustration", "Illustration set", "Making new ones"]
      }
    ]
  },
  {
    label: "Primitives",
    pages: [
      {
        to: "/primitives/actions",
        label: "Actions",
        icon: "check-circle",
        components: ["Button", "Button group", "Toggle", "Toggle group"]
      },
      {
        to: "/primitives/inputs",
        label: "Inputs",
        icon: "edit",
        components: [
          "Checkbox",
          "Slider",
          "Switch",
          "Radio group",
          "Field",
          "Select",
          "Combobox",
          "Input",
          "Input group",
          "Money input",
          "Textarea",
          "Input OTP",
          "Date picker",
          "Time picker"
        ]
      },
      {
        to: "/primitives/overlays",
        label: "Overlays",
        icon: "layers",
        components: [
          "Popover",
          "Tooltip",
          "Hover card",
          "Command",
          "Toast",
          "Dropdown menu",
          "Context menu",
          "Menubar",
          "Dialog",
          "Alert dialog",
          "Sheet",
          "Drawer"
        ]
      },
      {
        to: "/primitives/navigation",
        label: "Navigation",
        icon: "menu",
        components: ["Accordion", "Collapsible", "Navigation menu", "Sidebar", "Tabs", "Breadcrumb", "Pagination"]
      },
      {
        to: "/primitives/feedback",
        label: "Feedback",
        icon: "info",
        components: ["Skeleton", "Spinner", "Progress", "Empty", "Alert", "Badge", "Kbd"]
      },
      {
        to: "/primitives/data",
        label: "Data",
        icon: "chart-line",
        components: [
          "Chart",
          "Card",
          "Avatar",
          "Separator",
          "Scroll area",
          "Carousel",
          "Aspect ratio",
          "Resizable",
          "Table",
          "Data table"
        ]
      }
    ]
  },
  {
    label: "Money",
    pages: [
      {
        to: "/surfaces/home",
        label: "Home",
        icon: "home",
        components: ["Headline", "Money card", "Needs you", "Getting started", "Coming up", "Moving today"]
      },
      {
        to: "/surfaces/portfolio",
        label: "Portfolio",
        icon: "portfolio",
        components: [
          "Your money",
          "Holding row",
          "By stock and agent",
          "Allocation donut",
          "Cash card"
        ]
      },
      {
        to: "/surfaces/stocks",
        label: "Stocks and trading",
        icon: "stocks",
        components: [
          "Stock row",
          "Price change",
          "Market status",
          "Stock header",
          "Price chart",
          "Holding detail",
          "Trade box",
          "Order preview",
          "Trade progress",
          "Trade receipt"
        ]
      },
      {
        to: "/surfaces/activity",
        label: "Activity",
        icon: "activity",
        components: ["Activity filters", "Activity summary", "Activity item", "Activity details"]
      },
      {
        to: "/surfaces/funding",
        label: "Funding",
        icon: "bank",
        components: [
          "Deposit card",
          "Add cash dialog",
          "Withdraw flow",
          "Money input",
          "Address chip",
          "Recipient field"
        ]
      }
    ]
  },
  {
    label: "Agents",
    pages: [
      {
        to: "/surfaces/agents",
        label: "Agents",
        icon: "agents",
        components: [
          "Agents list",
          "Agent card",
          "Agent status",
          "Agent header",
          "Agent identity",
          "Profile header",
          "Chain check",
          "Agent rules",
          "Copy banner",
          "Public switch",
          "ERC-8004 row",
          "ERC-8004 option",
          "ERC-8004 listing",
          "Trade with this agent",
          "Today's usage",
          "History",
          "Agent results",
          "Rule changes"
        ]
      },
      {
        to: "/surfaces/agent-builder",
        label: "Agent builder",
        icon: "shield",
        components: ["Template card", "Rule row", "Rule fields", "Target mix", "Review", "Lock outcome"]
      },
      {
        to: "/surfaces/automations",
        label: "Automations",
        icon: "zap",
        components: [
          "Automation hero",
          "Automation results",
          "Run timeline",
          "Editor steps",
          "Editor summary",
          "Automations overview",
          "Automations list",
          "Automation row",
          "No automations"
        ]
      },
      {
        to: "/surfaces/approvals",
        label: "Approvals",
        icon: "approvals",
        components: ["Approval request", "Approvals list", "Intent status", "Decision line"]
      }
    ]
  },
  {
    label: "Account",
    pages: [
      {
        to: "/surfaces/chat",
        label: "Assistant",
        icon: "chat",
        components: [
          "Chat start",
          "Feedback dialog",
          "Chat message",
          "Answer rating",
          "Chat composer",
          "Chat result",
          "Trade approval card",
          "Withdrawal card",
          "Agent cards",
          "Confirm cards",
          "Memory"
        ]
      },
      {
        to: "/surfaces/notifications",
        label: "Notifications",
        icon: "bell",
        components: ["Notification center", "Telegram card", "Push card", "Quiet hours", "Notification rules"]
      },
      {
        to: "/surfaces/settings",
        label: "Settings and security",
        icon: "settings",
        components: [
          "Settings section",
          "Name field",
          "Name preview",
          "Name avatar",
          "ENS name",
          "Name badge",
          "Your name",
          "Gas mode picker",
          "Plan options",
          "Plan and usage",
          "Security cards",
          "Audit log",
          "Danger zone",
          "Export row",
          "Switch banner",
          "Profile holdings",
          "Profile agents"
        ]
      },
      {
        to: "/surfaces/admin",
        label: "Admin",
        icon: "key",
        components: [
          "Users",
          "Their plan",
          "Overrides",
          "Name moderation",
          "Their audit log",
          "Switches",
          "Feedback inbox",
          "Admin reason field"
        ]
      },
      {
        to: "/surfaces/sign-in",
        label: "Sign-in and recovery",
        icon: "face-id",
        components: ["Create account", "Passkey sign-in", "Eligibility choice", "Recovery steps"]
      }
    ]
  },
  {
    label: "Showcase",
    pages: [
      {
        to: "/states",
        label: "States",
        icon: "check-circle",
        components: ["Outcome", "Agent trade", "Waiting note", "Market closed", "Automation run", "Nothing yet"]
      },
      { to: "/social", label: "Social images", icon: "share", components: ["Link preview"] }
    ]
  }
]

/** A section's anchor: its component's name in kebab case. */
export const anchorOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
