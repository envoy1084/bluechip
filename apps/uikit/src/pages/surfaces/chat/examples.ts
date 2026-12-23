// Example data for the assistant's page, shaped as the web app's chat shows it. Every name and number is an example.
import type { ResearchCitation } from "@bluechip/ui/bluechip/research-card"
import type { ToolCallState } from "@bluechip/ui/bluechip/tool-call-row"
import type { IconName } from "@bluechip/ui/icons/icon"

export const NIMBUS = { id: "agt_01JDX4N7NIMBUS", name: "Nimbus", status: "active" } as const
const ORBIT = { id: "agt_01JDX4P2ORBIT", name: "Orbit", status: "paused" } as const
export const AGENTS = [NIMBUS, ORBIT] as const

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

/** The chat notices, one per way an answer stops early (`ERROR_LOOK` in the web), worded as the server sends them. */
export const NOTICES: ReadonlyArray<{
  readonly label: string
  readonly icon: IconName
  readonly quiet: boolean
  readonly message: string
}> = [
  { label: "Cancelled", icon: "stop", quiet: true, message: "Stopped." },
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
    message: "You've used today's assistant budget, so I'll stop here. It resets at midnight UTC; " +
      "everything else in bluechip still works."
  },
  {
    label: "Too many steps",
    icon: "warning",
    quiet: false,
    message: "That took more steps than I'm allowed in one go. Tell me what to do next and I'll carry on."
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
