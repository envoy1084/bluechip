// The chat's start screen (`Conversation`'s fresh state and `ChatStart` in the web): the prompt, the composer and
// ideas that fit where you are; and the feedback dialog a thumb down opens (`FeedbackDialog` in the web's feedback).
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@bluechip/ui/components/dialog"
import { Field, FieldError, FieldLabel } from "@bluechip/ui/components/field"
import { Textarea } from "@bluechip/ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { NIMBUS } from "./examples.ts"
import { Composer } from "./Messages.tsx"

interface Idea {
  readonly icon: IconName
  readonly ask: string
  readonly hint: string
}

// The ideas `startIdeas` and `agentIdeas` give for each situation, as the web words them.
const IDEAS: Readonly<Record<"noMoney" | "noAgent" | "agents" | "agent", ReadonlyArray<Idea>>> = {
  noMoney: [
    { icon: "wallet", ask: "How do I add money?", hint: "USDC on Base, ready in minutes" },
    { icon: "help", ask: "What is bluechip?", hint: "Stocks, agents and Face ID in a minute" },
    { icon: "shield", ask: "What can an agent do on its own?", hint: "And what always waits for you" },
    { icon: "agents", ask: "Create an agent that buys Apple every week", hint: "Set it up now, fund it later" }
  ],
  noAgent: [
    { icon: "stocks", ask: "Buy $50 of Apple", hint: "With your Face ID" },
    { icon: "agents", ask: "Create an agent that only rebalances", hint: "Set a target mix in words" },
    { icon: "zap", ask: "Buy $50 of Apple every Monday", hint: "An automation from one sentence" },
    { icon: "portfolio", ask: "How did I do this week?", hint: "Profit by stock" }
  ],
  agents: [
    { icon: "activity", ask: "What did my agents do today?", hint: "Trades, refusals and approvals" },
    { icon: "portfolio", ask: "How did I do this week?", hint: "Profit by stock and by agent" },
    { icon: "agents", ask: "Create an agent that only rebalances", hint: "Set a target mix in words" },
    { icon: "zap", ask: "Buy $50 of Apple every Monday", hint: "An automation from one sentence" }
  ],
  agent: [
    { icon: "activity", ask: "What has this agent done this week?", hint: "Its trades and why" },
    { icon: "stocks", ask: "Buy $50 of Nvidia", hint: "Through its rules" },
    { icon: "zap", ask: "Add an automation to this agent", hint: "On a schedule, a price or the news" },
    { icon: "pause", ask: "Pause this agent", hint: "Nothing trades until you resume" }
  ]
}

function ChatStart({ situation, spent = false }: {
  readonly situation: keyof typeof IDEAS
  readonly spent?: boolean
}) {
  const agent = situation === "agent"

  return (
    <div className="mx-auto grid w-full max-w-[800px] gap-6 py-6">
      <div className="grid justify-items-center gap-2 text-center">
        <Illustration name="chat" variant="halftone" size={132} animate className="-mb-1" />
        <h2 className="text-[28px] font-semibold tracking-[-0.035em] text-balance">
          {agent ? "Ask Nimbus" : "What should we do today?"}
        </h2>
        <p className="max-w-[46ch] text-body-sm text-g-600">
          {agent ?
            "Buys and sells Nvidia and Apple, up to $100 at once on its own. Trades you ask for here go through it." :
            situation === "agents" ?
            "Ask about your money, trade, or set up an agent. Pick an agent in the box and its trades go through it." :
            "Ask about your money, trade, or set up an agent."}
        </p>
      </div>
      {spent ?
        (
          <LimitNotice title="The assistant is done for today" resetsAt="01:00">
            You've used today's assistant budget. Everything else in bluechip still works.
          </LimitNotice>
        ) :
        null}
      <Composer onSend={() => undefined} agent={agent ? NIMBUS.id : null} />
      <ul aria-label="Ideas to start with" className="grid gap-2.5 sm:grid-cols-2">
        {IDEAS[situation].map((idea) => (
          <li key={idea.ask}>
            <button
              type="button"
              className="group/idea flex h-full w-full cursor-pointer items-start gap-3 rounded-[14px] bg-white p-3.5 text-left shadow-e1 transition-[box-shadow,transform] duration-fast ease-brand hover:-translate-y-px hover:shadow-e2"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-blue-50 text-blue">
                <Icon name={idea.icon} size={16} />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <b className="text-[14px] font-semibold group-hover/idea:text-blue">{idea.ask}</b>
                <span className="text-label-sm text-g-500">{idea.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

const KINDS = [
  { kind: "broken", label: "Something broke", asks: "What were you doing, and what happened?" },
  { kind: "wrong", label: "Looks wrong", asks: "What looks wrong, and what did you expect?" },
  { kind: "confusing", label: "Confusing", asks: "What was hard to follow?" },
  { kind: "missing", label: "Missing", asks: "What would you like bluechip to do?" },
  { kind: "idea", label: "An idea", asks: "What's your idea?" },
  { kind: "other", label: "Something else", asks: "What would you like to tell us?" }
] as const

type Kind = (typeof KINDS)[number]["kind"]

const PROBLEMS = {
  failed: "It didn't send. Try again in a moment.",
  tooMany: "That's a lot of feedback for one day. Send more tomorrow."
} as const

/** The dialog as Feedback in the sidebar opens it, or a thumb down (`down`) under an answer. */
function FeedbackDialog({ down = false, fails }: { readonly down?: boolean; readonly fails?: keyof typeof PROBLEMS }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>(down ? "wrong" : "broken")
  const [text, setText] = useState("")
  const [empty, setEmpty] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const send = () => {
    setProblem(null)
    if (text.trim() === "") return setEmpty(true)
    setSending(true)
    setTimeout(() => {
      setSending(false)
      if (fails === undefined) setOpen(false)
      else setProblem(PROBLEMS[fails])
    }, 800)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" />}>
        {down
          ? (
            <>
              <Icon name="thumbs-down" size={16} />Rate an answer down
            </>
          )
          : "Send feedback"}
      </DialogTrigger>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{down ? "What went wrong?" : "Send feedback"}</DialogTitle>
          <DialogDescription>bluechip's team reads every message.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {down ? null : (
            <ToggleGroup
              variant="outline"
              size="sm"
              aria-label="What it is"
              value={[kind]}
              onValueChange={(picked) => {
                const next = KINDS.find((each) => each.kind === picked.at(-1))?.kind
                if (next !== undefined) setKind(next)
              }}
              className="flex flex-wrap gap-1.5"
            >
              {KINDS.map((each) => (
                <ToggleGroupItem key={each.kind} value={each.kind} className="bg-white px-2.5">
                  {each.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          <Field name="text" invalid={empty}>
            <FieldLabel>
              {down ? "What was wrong with this answer?" : KINDS.find((each) => each.kind === kind)?.asks}
            </FieldLabel>
            <Textarea
              value={text}
              onChange={(event) => {
                setText(event.currentTarget.value)
                setEmpty(false)
              }}
              rows={4}
              maxLength={2000}
            />
            <FieldError match={empty}>Write a few words, so we know what to look at.</FieldError>
          </Field>
          {problem === null ? null : <p role="alert" className="text-label-sm font-medium text-loss">{problem}</p>}
        </DialogBody>
        <DialogFooter>
          <Button loading={sending} onClick={send}>Send</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function StartSections() {
  return (
    <>
      <KitSection
        name="Chat start"
        purpose="A new chat before its first message: what to ask, the box, and ideas for where you are."
        source="@bluechip/ui/illustrations/illustration"
        usedIn={["assistant"]}
      >
        <InContext frame="page">
          <StateSwitch
            states={[
              { label: "No money yet", render: () => <ChatStart situation="noMoney" /> },
              { label: "No agent yet", render: () => <ChatStart situation="noAgent" /> },
              { label: "Agents at work", render: () => <ChatStart situation="agents" /> },
              { label: "An agent picked", render: () => <ChatStart situation="agent" /> },
              { label: "Done for today", render: () => <ChatStart situation="agents" spent /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="A new chat, until its first message turns it into the thread"
          copy={[
            "An idea sends itself: it's written as you'd ask it, with a hint of what comes back.",
            "With an agent picked, its rules in one line, and the trades go through it."
          ]}
        />
      </KitSection>

      <KitSection
        name="Feedback dialog"
        purpose="Writing to bluechip's team, from Feedback in the sidebar, ⌘K or a thumb down."
        source="@bluechip/ui/components/dialog"
        usedIn={["assistant", "shell"]}
      >
        <InContext frame="card" className="grid justify-items-start">
          <StateSwitch
            states={[
              { label: "Send feedback", render: () => <FeedbackDialog /> },
              { label: "A thumb down", render: () => <FeedbackDialog down /> },
              { label: "Didn't send", render: () => <FeedbackDialog fails="failed" /> },
              { label: "Too many today", render: () => <FeedbackDialog fails="tooMany" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="The one way to ask for feedback: a new place opens this dialog with what it's about"
          copy={[
            "A thumb down skips the kinds and asks what was wrong with this answer.",
            "Sent says Thanks, bluechip's team will read it."
          ]}
        />
      </KitSection>
    </>
  )
}
