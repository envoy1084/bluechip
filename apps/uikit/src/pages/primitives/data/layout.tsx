import { AccountAvatar, AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { AspectRatio } from "@bluechip/ui/components/aspect-ratio"
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@bluechip/ui/components/avatar"
import { Button } from "@bluechip/ui/components/button"
import { Carousel, CarouselContent, CarouselControls, CarouselItem } from "@bluechip/ui/components/carousel"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@bluechip/ui/components/resizable"
import { ScrollArea } from "@bluechip/ui/components/scroll-area"
import { Separator } from "@bluechip/ui/components/separator"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { Halftone } from "@bluechip/ui/motion/halftone"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { AGENTS, STOCKS, TRADES } from "../examples.ts"

export function AvatarSection() {
  return (
    <KitSection
      name="Avatar"
      purpose="A face or initials in a circle, with a fallback. Not used in the web app yet: agents are AgentAvatar (their butterfly) and you are AccountAvatar."
      source="@bluechip/ui/components/avatar"
      usedIn={[]}
    >
      <InContext className="flex flex-wrap items-center gap-x-10 gap-y-6">
        <span className="flex items-center gap-2.5">
          <Avatar size="sm">
            <AvatarFallback>AR</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>AR</AvatarFallback>
          </Avatar>
          <Avatar size="lg">
            <AvatarFallback>AR</AvatarFallback>
            <AvatarBadge>Online</AvatarBadge>
          </Avatar>
        </span>
        <AvatarGroup>
          {AGENTS.map((agent) => <AgentAvatar key={agent.id} agentId={agent.id} label={agent.name} />)}
        </AvatarGroup>
        <AccountAvatar size="lg" label="Alex Rivera" />
      </InContext>
      <UsageNote
        when="A person who isn't you or an agent, such as an admin in the audit log. Agents always get their butterfly."
        props={[["size", "sm, md, lg."], ["AvatarFallback", "Initials or an icon when there's no picture."]]}
      />
    </KitSection>
  )
}

export function SeparatorSection() {
  return (
    <KitSection
      name="Separator"
      purpose="A hairline between groups. Decorative unless it separates real sections. Not used in the web app yet: its rows draw their own borders."
      source="@bluechip/ui/components/separator"
      usedIn={[]}
    >
      <InContext frame="sheet" className="grid gap-4">
        <div className="flex h-4 items-center gap-3.5 text-[13.5px] text-g-600">
          <span>Overview</span>
          <Separator orientation="vertical" />
          <span>Journal</span>
          <Separator orientation="vertical" />
          <span>Usage</span>
        </div>
        <Separator />
        <div className="flex items-center gap-3 text-caption text-g-400">
          <Separator className="flex-1" />
          <span>or</span>
          <Separator className="flex-1" />
        </div>
        <Button variant="secondary">
          <Icon name="face-id" size={16} />Sign in with a passkey
        </Button>
      </InContext>
      <UsageNote
        when="Between groups that don't have a card of their own."
        props={[["orientation", "horizontal or vertical."]]}
      />
    </KitSection>
  )
}

export function ScrollAreaSection() {
  return (
    <KitSection
      name="Scroll area"
      purpose="A region that scrolls with a slim, quiet scrollbar and still works with the keyboard and wheel. Not used in the web app yet."
      source="@bluechip/ui/components/scroll-area"
      usedIn={[]}
    >
      <InContext className="grid items-start gap-4 md:grid-cols-2">
        <ScrollArea aria-label="Recent trades" className="h-60 rounded-lg bg-white shadow-e1">
          <div className="px-3.5 py-1.5">
            {TRADES.slice(0, 14).map((trade) => (
              <div
                key={trade.id}
                className="flex items-center gap-2.5 border-b border-g-100 py-[9px] text-[13.5px] last:border-b-0"
              >
                <TickerChip symbol={trade.symbol} size="sm" />
                <span className="min-w-0 flex-1">
                  {trade.side === "buy" ? "Bought" : "Sold"} {formatMoney(trade.dollars)}
                </span>
                <span className="text-label-sm text-g-500 tabular-nums">{trade.day} Nov</span>
              </div>
            ))}
          </div>
        </ScrollArea>
        <ScrollArea aria-label="Stocks" orientation="horizontal" className="rounded-lg bg-white shadow-e1">
          <div className="flex w-max gap-2.5 p-3.5">
            {STOCKS.map((stock) => (
              <div
                key={stock.symbol}
                className="grid w-32 justify-items-start gap-1 rounded-[12px] bg-g-50 p-3 text-label"
              >
                <TickerChip symbol={stock.symbol} />
                <strong className="mt-1 font-semibold">{stock.name}</strong>
                <span className="tabular-nums">{formatMoney(stock.price)}</span>
              </div>
            ))}
          </div>
        </ScrollArea>
      </InContext>
      <UsageNote
        when="A fixed-height list inside a panel. The page itself scrolls natively."
        props={[["orientation", "vertical (default), horizontal or both."], ["aria-label", "Names the region."]]}
      />
    </KitSection>
  )
}

export function CarouselSection() {
  return (
    <KitSection
      name="Carousel"
      purpose="A row of cards you page through with arrows, dots, the arrow keys, or a swipe. Not used in the web app yet."
      source="@bluechip/ui/components/carousel"
      usedIn={[]}
    >
      <InContext>
        <Carousel aria-label="Templates">
          <CarouselContent>
            {AGENTS.map((agent, index) => (
              <CarouselItem key={agent.id} aria-label={`${index + 1} of ${AGENTS.length}`}>
                <div className="flex h-full flex-col items-start gap-2.5 rounded-lg bg-white p-4 shadow-e1">
                  <AgentAvatar agentId={agent.id} size="lg" />
                  <h3 className="text-body font-semibold">{agent.name}</h3>
                  <p className="text-label text-g-600">{agent.says}</p>
                  <Button variant="secondary" size="sm" className="mt-auto">Start from this</Button>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselControls />
        </Carousel>
      </InContext>
      <UsageNote
        when="A few alternatives of equal weight where space is short. Never for something people must see."
        props={[["opts", "Embla's options (loop, align)."], ["CarouselControls", "Arrows and dots together."]]}
      />
    </KitSection>
  )
}

export function AspectRatioSection() {
  return (
    <KitSection
      name="Aspect ratio"
      purpose="Keeps art at a fixed shape at any width. Not used in the web app yet: its halftone banners set their own heights."
      source="@bluechip/ui/components/aspect-ratio"
      usedIn={[]}
    >
      <InContext className="grid grid-cols-2 items-end gap-4 md:grid-cols-[2fr_1fr]">
        <figure className="col-span-2 grid gap-2 md:col-span-1">
          <AspectRatio ratio={16 / 9} className="overflow-hidden rounded-lg bg-white shadow-e1">
            <Halftone scene="market" still interactive={false} />
          </AspectRatio>
          <figcaption className="text-label-sm text-g-500">16 by 9</figcaption>
        </figure>
        <figure className="grid gap-2">
          <AspectRatio ratio={1} className="overflow-hidden rounded-lg bg-white shadow-e1">
            <Halftone scene="logo" still interactive={false} />
          </AspectRatio>
          <figcaption className="text-label-sm text-g-500">Square</figcaption>
        </figure>
      </InContext>
      <UsageNote when="Art and media that must not stretch." props={[["ratio", "Width over height, like 16 / 9."]]} />
    </KitSection>
  )
}

export function ResizableSection() {
  return (
    <KitSection
      name="Resizable"
      purpose="Panels you resize by dragging the handle, or with the arrow keys once it's focused. Not used in the web app yet."
      source="@bluechip/ui/components/resizable"
      usedIn={[]}
    >
      <InContext frame="page" className="h-[240px]">
        <ResizablePanelGroup>
          <ResizablePanel id="chats" defaultSize="32%" minSize="20%" maxSize="70%">
            <div className="grid content-start gap-2 p-4 text-[13.5px]">
              <span className="text-caption font-semibold text-g-400">Chats</span>
              <span>Buy Nvidia on Fridays</span>
              <span>Keep the mix</span>
            </div>
          </ResizablePanel>
          <ResizableHandle aria-label="Resize the chats" />
          <ResizablePanel id="chat" minSize="30%">
            <div className="grid content-start gap-2 p-4 text-[13.5px]">
              <span className="text-caption font-semibold text-g-400">Chat</span>
              <p className="text-label text-g-600">
                “Buy $50 of Apple every Friday, and ask me before anything bigger.”
              </p>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </InContext>
      <UsageNote
        when="A desktop workspace where people choose how much room each part gets."
        props={[["defaultSize, minSize, maxSize", "Percent strings."], [
          "ResizableHandle",
          "A grip people drag; withHandle false for a line only."
        ]]}
      />
    </KitSection>
  )
}
