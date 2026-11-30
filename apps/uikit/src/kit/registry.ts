// Every page of the kit, in the sidebar's order: its route, its name, and the components it shows (what the search
// finds, each linking to its section's anchor, `#` + the component's name in kebab case). The web app is the source
// of truth: each surface page shows what its feature's screens show, built from the same `@bluechip/ui` components.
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
      { to: "/brand/logo", label: "Logo", icon: "star", components: ["Logo", "App icon"] },
      { to: "/brand/voice", label: "Voice", icon: "text", components: ["Words", "Copy rules"] }
    ]
  },
  {
    label: "Foundations",
    pages: [
      { to: "/foundations/colour", label: "Colour", icon: "palette", components: ["Palette", "Tickers"] },
      { to: "/foundations/type", label: "Type", icon: "text", components: ["Type scale", "Numbers"] },
      { to: "/foundations/space", label: "Space and depth", icon: "layers", components: ["Spacing", "Elevation"] },
      { to: "/foundations/icons", label: "Icons", icon: "grid", components: ["Icon"] },
      { to: "/foundations/motion", label: "Motion", icon: "play", components: ["Easing", "Number roll"] },
      { to: "/foundations/illustrations", label: "Illustrations", icon: "image", components: ["Illustration"] }
    ]
  },
  {
    label: "Primitives",
    pages: [
      { to: "/primitives/actions", label: "Actions", icon: "check-circle", components: ["Button", "Toggle"] },
      { to: "/primitives/inputs", label: "Inputs", icon: "edit", components: ["Input", "Select", "Switch"] },
      { to: "/primitives/overlays", label: "Overlays", icon: "layers", components: ["Dialog", "Sheet", "Toast"] },
      { to: "/primitives/navigation", label: "Navigation", icon: "menu", components: ["Tabs", "Sidebar"] },
      { to: "/primitives/feedback", label: "Feedback", icon: "info", components: ["Alert", "Skeleton", "Empty"] },
      { to: "/primitives/data", label: "Data", icon: "chart-line", components: ["Table", "Chart", "Card"] }
    ]
  },
  {
    label: "Money",
    pages: [
      { to: "/surfaces/home", label: "Home", icon: "home", components: ["Portfolio summary"] },
      { to: "/surfaces/portfolio", label: "Portfolio", icon: "portfolio", components: ["Holding row"] },
      { to: "/surfaces/stocks", label: "Stocks and trading", icon: "stocks", components: ["Stock row"] },
      { to: "/surfaces/activity", label: "Activity", icon: "activity", components: ["Activity item"] },
      { to: "/surfaces/funding", label: "Funding", icon: "bank", components: ["Deposit card"] }
    ]
  },
  {
    label: "Agents",
    pages: [
      { to: "/surfaces/agents", label: "Agents", icon: "agents", components: ["Agent status"] },
      { to: "/surfaces/agent-builder", label: "Agent builder", icon: "shield", components: ["Policy row"] },
      { to: "/surfaces/automations", label: "Automations", icon: "zap", components: ["Automation"] },
      { to: "/surfaces/approvals", label: "Approvals", icon: "approvals", components: ["Trade approval card"] }
    ]
  },
  {
    label: "Account",
    pages: [
      { to: "/surfaces/chat", label: "Assistant", icon: "chat", components: ["Chat message"] },
      { to: "/surfaces/notifications", label: "Notifications", icon: "bell", components: ["Notification"] },
      { to: "/surfaces/settings", label: "Settings and security", icon: "settings", components: ["Security"] },
      { to: "/surfaces/admin", label: "Admin", icon: "key", components: ["Admin"] },
      { to: "/surfaces/sign-in", label: "Sign-in and recovery", icon: "face-id", components: ["Passkey button"] },
      { to: "/surfaces/landing", label: "Landing and help", icon: "globe", components: ["Landing"] }
    ]
  },
  {
    label: "Showcase",
    pages: [
      { to: "/screens", label: "Screens", icon: "monitor", components: [] },
      { to: "/states", label: "States", icon: "check-circle", components: ["Outcome"] },
      { to: "/social", label: "Social images", icon: "share", components: ["Link preview"] }
    ]
  }
]

/** A section's anchor: its component's name in kebab case. */
export const anchorOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
