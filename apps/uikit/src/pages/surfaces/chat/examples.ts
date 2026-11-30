// Example data for the assistant's page, shaped as the web app's chat shows it. Every name and number is an example.
import type { ResearchCitation } from "@bluechip/ui/bluechip/research-card"
import type { ToolCallState } from "@bluechip/ui/bluechip/tool-call-row"
import type { IconName } from "@bluechip/ui/icons/icon"

export const NIMBUS = { id: "agt_01JDX4N7NIMBUS", name: "Nimbus" } as const
export const ORBIT = { id: "agt_01JDX4P2ORBIT", name: "Orbit" } as const
export const AGENTS = [NIMBUS, ORBIT] as const

/** The chats in the sidebar, newest first, each with the agent it trades through. */
export const CONVERSATIONS: ReadonlyArray<{
  readonly id: string
  readonly title: string
  readonly agent: (typeof AGENTS)[number] | null
  readonly when: string
}> = [
  { id: "c1", title: "Nvidia before earnings", agent: NIMBUS, when: "5 min ago" },
  { id: "c2", title: "Rebalance to 60/40", agent: null, when: "Yesterday, 18:20" },
  { id: "c3", title: "A stop-loss for Apple", agent: ORBIT, when: "Tue 24 Nov, 09:12" },
  { id: "c4", title: "How gas works", agent: null, when: "Sat 21 Nov, 16:40" }
]

/** The start screen's ideas: the ask and its hint (`startIdeas` in the web). */
export const IDEAS: ReadonlyArray<{ readonly icon: IconName; readonly ask: string; readonly hint: string }> = [
  { icon: "portfolio", ask: "How is my portfolio doing?", hint: "Its value, today's move and your biggest holdings" },
  { icon: "agent", ask: "Make me an agent for Nvidia and Apple", hint: "Drafted with its limits, locked with Face ID" },
  { icon: "zap", ask: "Tell me when Tesla falls 5% in a day", hint: "An automation that only tells you" },
  { icon: "chart-line", ask: "What did my agents do this week?", hint: "Their trades and what each one made" }
]

export const QUESTION = "How did Nvidia do today, and should Nimbus buy more before earnings?"

export const ANSWER = [
  "[[NVDA]] closed at **$181.42**, up 2.4% today, and Chainlink's price is 0.1% from the pool's, so trades are fair.",
  "",
  "Nimbus can still spend **$150** of its $250 today, at most $100 a trade. Before earnings, a smaller buy keeps you",
  "inside its 30% cap on one stock:",
  "",
  "- Buy $50 now, at the pool's price",
  "- Hold the rest until the results on Wednesday",
  "",
  "I can't tell you what the results will be. Want me to prepare the $50 buy for your Face ID?"
].join("\n")

/** The turn's tool rows, as `toolLabel` words them. */
export const TOOL_ROWS: ReadonlyArray<{
  readonly id: string
  readonly state: ToolCallState
  readonly label: string
  readonly result?: string
}> = [
  { id: "t1", state: "done", label: "Looked up the stock", result: "$181.42" },
  { id: "t2", state: "done", label: "Checked what the agent has used", result: "$100 of $250" },
  { id: "t3", state: "done", label: "Searched the web", result: "3 pages" }
]

export const RESEARCH_QUERY = "Nvidia earnings date November 2026"

export const CITATIONS: ReadonlyArray<ResearchCitation> = [
  {
    url: "https://example.com/markets/nvidia-q3-preview",
    title: "Nvidia reports on Wednesday: what to watch",
    citedText: "The company reports third-quarter results after the close on Wednesday."
  },
  { url: "https://www.example.org/chip-makers-week", title: "", citedText: null },
  {
    url: "https://example.com/markets/nvidia-q3-preview",
    title: "Nvidia reports on Wednesday: what to watch",
    citedText: null
  }
]

/** The chat notices, one per way an answer stops early (`ERROR_LOOK` in the web). */
export const NOTICES: ReadonlyArray<{
  readonly label: string
  readonly icon: IconName
  readonly quiet: boolean
  readonly message: string
}> = [
  { label: "Cancelled", icon: "stop", quiet: true, message: "You stopped this answer." },
  {
    label: "Interrupted",
    icon: "bolt-off",
    quiet: true,
    message: "The connection dropped, so I stopped here. Ask again and I'll carry on."
  },
  {
    label: "Budget",
    icon: "warning",
    quiet: false,
    message: "You've used today's assistant budget. It resets at midnight."
  },
  {
    label: "Too many steps",
    icon: "warning",
    quiet: false,
    message: "That took too many steps for one answer. Ask a smaller part of it."
  },
  {
    label: "Unavailable",
    icon: "warning",
    quiet: false,
    message: "The assistant can't answer right now. Nothing was changed. Try again in a moment."
  }
]

export const PICKER_RULES = {
  can: [
    "Buy and sell Nvidia and Apple",
    "Spend up to $250 a day",
    "Trade up to $100 at a time, and ask you before anything bigger"
  ],
  never: ["Send money out of your account", "Put over 30% of your money in one stock"]
} as const
