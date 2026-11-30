// The chat page as `ChatScreen` lays it out: the chats' own sidebar, the header with the conversation's title and its
// agent, then one conversation in a centred column with the composer under it.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { ChatConversation, ChatConversationContent, ChatScrollButton } from "@bluechip/ui/bluechip/chat-conversation"
import { ChatMessage } from "@bluechip/ui/bluechip/chat-message"
import { ResearchCard } from "@bluechip/ui/bluechip/research-card"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider
} from "@bluechip/ui/components/sidebar"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { LoadProblem } from "../account-frames/Empty.tsx"
import { ANSWER, CITATIONS, CONVERSATIONS, IDEAS, NIMBUS, QUESTION, RESEARCH_QUERY } from "./examples.ts"
import { Composer, ToolRows } from "./Messages.tsx"
import { StockResult } from "./Results.tsx"
import { ApprovalExample } from "./TradeCards.tsx"

export type ChatScreenState = "start" | "answer" | "loading" | "failed" | "spent"

const COLUMN = "mx-auto w-full max-w-[720px] px-4 md:px-6"

/** The chats' sidebar: New chat, then every conversation, newest first, each with the agent it trades through. */
function Threads() {
  return (
    <aside
      aria-label="Chats"
      className="hidden w-[288px] shrink-0 flex-col border-r border-ink/6 bg-canvas p-2 md:flex"
    >
      <SidebarHeader className="h-auto px-0.5">
        <Button variant="secondary" size="sm" className="w-full justify-start">
          <Icon name="plus" size={14} />New chat
        </Button>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Chats</SidebarGroupLabel>
          <SidebarMenu>
            {CONVERSATIONS.map((conversation, index) => (
              <SidebarMenuItem key={conversation.id}>
                <SidebarMenuButton isActive={index === 0} className="h-auto items-start py-2">
                  <i className="grid h-[26px] w-[26px] shrink-0 place-items-center not-italic">
                    {conversation.agent === null ?
                      <Icon name="chat" size={18} /> :
                      <AgentAvatar agentId={conversation.agent.id} size="sm" />}
                  </i>
                  <span className="grid gap-px">
                    <span className="truncate">{conversation.title}</span>
                    <span className="truncate text-caption font-normal text-g-500">
                      {conversation.agent === null
                        ? conversation.when
                        : `${conversation.agent.name}, ${conversation.when}`}
                    </span>
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </aside>
  )
}

const BUDGET_SPENT = (
  <Alert>
    <AlertDescription>
      You've used today's assistant budget. It resets at 00:00, and everything else in bluechip still works.
    </AlertDescription>
  </Alert>
)

/** Before the first message: the prompt in the middle, the composer, then ideas to start with. */
function StartScreen() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`${COLUMN} my-auto grid gap-6 py-10`}>
        <div className="grid justify-items-center gap-2 text-center">
          <Illustration name="chat" variant="halftone" size={132} animate className="-mb-1" />
          <h2 className="text-[28px] font-semibold tracking-[-0.035em] text-balance">Ask Nimbus</h2>
          <p className="max-w-[46ch] text-body-sm text-g-600">
            Buys and sells Nvidia and Apple, up to $250 a day. Trades you ask for here go through it.
          </p>
        </div>
        <Composer />
        <ul aria-label="Ideas to start with" className="grid gap-2.5 sm:grid-cols-2">
          {IDEAS.map((idea) => (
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
    </div>
  )
}

function Thread({ state }: { readonly state: Exclude<ChatScreenState, "start"> }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatConversation label="Messages" className="max-h-[720px]">
        <ChatConversationContent className={`${COLUMN} grid gap-5 pt-6 pb-8`}>
          {state === "loading" ?
            (
              <div aria-busy className="grid gap-4">
                <SkeletonBlock className="ml-auto h-10 w-64 rounded-[16px]" />
                <SkeletonBlock className="h-24 w-full rounded-lg" />
              </div>
            ) :
            state === "failed" ?
            <LoadProblem what="this conversation" size="sm" /> :
            (
              <div className="grid gap-5">
                <ChatMessage from="you" text={QUESTION} />
                <ChatMessage
                  from="bluechip"
                  text={ANSWER}
                  toolCalls={<ToolRows />}
                  attachments={
                    <div className="grid gap-3">
                      <StockResult />
                      <ResearchCard query={RESEARCH_QUERY} citations={CITATIONS} />
                    </div>
                  }
                />
                <ChatMessage from="you" text="Yes, buy $50 now." />
                <ChatMessage
                  from="bluechip"
                  text="Here it is at the pool's price now. Approve it with Face ID and it goes."
                  attachments={<ApprovalExample />}
                />
              </div>
            )}
        </ChatConversationContent>
        <ChatScrollButton />
      </ChatConversation>
      <div className={`${COLUMN} grid gap-2.5 pb-4`}>
        {state === "spent" ? BUDGET_SPENT : null}
        <Composer locked />
      </div>
    </div>
  )
}

/** The whole chat page in one of its states; on a phone the chats' sidebar is a sheet, so it's left out. */
export function ChatScreenExample({ state }: { readonly state: ChatScreenState }) {
  return (
    <SidebarProvider className="min-h-0" shortcut={false}>
      <div className="flex w-full bg-canvas">
        <Threads />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-[60px] shrink-0 items-center justify-between gap-3 border-b border-ink/6 bg-canvas/90 px-4 py-2.5 md:px-5">
            <div className="flex min-w-0 items-center gap-1.5">
              <Button variant="ghost" size="icon-sm" aria-label="Toggle sidebar" className="-ml-1.5">
                <Icon name="sidebar" size={18} />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Toggle chats" className="text-g-500">
                <Icon name="chat" size={18} />
              </Button>
              <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em]">
                {state === "start" ? "New chat" : "Nvidia before earnings"}
              </h1>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-blue/10 py-0.5 pr-2.5 pl-0.5 text-label-sm font-medium text-blue">
              <AgentAvatar agentId={NIMBUS.id} size="sm" className="size-5" />
              {NIMBUS.name}
            </span>
          </header>
          {state === "start" ? <StartScreen /> : <Thread state={state} />}
        </div>
      </div>
    </SidebarProvider>
  )
}
