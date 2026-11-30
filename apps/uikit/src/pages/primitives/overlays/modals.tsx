import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@bluechip/ui/components/alert-dialog"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@bluechip/ui/components/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@bluechip/ui/components/drawer"
import { Input } from "@bluechip/ui/components/input"
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@bluechip/ui/components/sheet"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { LimitList } from "../limit-list.tsx"

export function DialogSection() {
  return (
    <KitSection
      name="Dialog"
      purpose="A focused task over the page: withdrawing cash, renaming. It traps focus, closes on Esc or a press outside, and gives focus back."
      source="@bluechip/ui/components/dialog"
      usedIn={["funding"]}
    >
      <InContext className="flex flex-wrap items-center gap-3">
        <Dialog>
          <DialogTrigger render={<Button variant="secondary" />}>
            <Icon name="upload" size={16} />Withdraw
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Withdraw cash</DialogTitle>
              <DialogDescription>
                USDC goes to an address of yours on Base. You confirm it with Face ID.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="grid gap-1.5">
                <label htmlFor="withdraw-address" className="text-[13.5px] font-medium">To this address on Base</label>
                <Input id="withdraw-address" placeholder="0x…" className="font-mono" autoComplete="off" />
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
              <Button>Review withdrawal</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>
            <Icon name="shield" size={16} />Its limits
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tech picker's limits</DialogTitle>
              <DialogDescription>Locked with Face ID until 24 Feb. It can never go past them.</DialogDescription>
            </DialogHeader>
            <DialogBody scrollable>
              <LimitList />
              <p className="text-label text-g-500">
                Base checks every trade against them before it happens. A trade that breaks one doesn't go through.
              </p>
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </InContext>
      <UsageNote
        when="A task of a step or two that needs your attention. Something that can't be undone is an Alert dialog; detail you read beside the page is a Sheet."
        props={[
          [
            "DialogHeader, DialogBody, DialogFooter",
            "Title and line, the content (scrollable for long content), then the actions, the main one last."
          ],
          ["DialogClose render", "Turns any button into one that closes it."]
        ]}
        copy={["The title is the task (“Withdraw cash”); the line under it says what will happen."]}
      />
    </KitSection>
  )
}

export function AlertDialogSection() {
  return (
    <KitSection
      name="Alert dialog"
      purpose="Asks before something that can't be undone. A press outside doesn't close it, and focus starts on the way to keep things as they are."
      source="@bluechip/ui/components/alert-dialog"
      usedIn={["shared ConfirmDialog: assistant, automations, security"]}
    >
      <InContext className="flex flex-wrap items-center gap-3">
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="danger" />}>
            <Icon name="trash" size={16} />Delete everything
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogIcon name="trash" />
            <AlertDialogHeader>
              <AlertDialogTitle>Delete everything bluechip remembers?</AlertDialogTitle>
              <AlertDialogDescription>
                It forgets every preference, rule, goal and fact, and stops recalling your earlier conversations. Your
                conversations, agents and money stay as they are.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep them</AlertDialogCancel>
              <AlertDialogAction>Delete everything</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="secondary" />}>Delete chat</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogIcon name="trash" />
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
              <AlertDialogDescription>
                “Buy Nvidia on Fridays” goes for good. Agents and automations it made stay as they are.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction>Delete chat</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </InContext>
      <UsageNote
        when="Deleting, removing, signing out a device. The web app wraps it as ConfirmDialog, whose action is a red button or Face ID."
        props={[
          ["AlertDialogIcon", "The action's icon in its tile (trash, key, lock)."],
          ["AlertDialogCancel", "First, so it takes focus: “Keep it”, “Keep them”, “Keep agent”."],
          ["AlertDialogAction", "The irreversible action, named exactly."]
        ]}
        copy={[
          "The title asks the question: “Delete this chat?”",
          "The line says what goes and what stays: “Your conversations, agents and money stay as they are.”"
        ]}
      />
    </KitSection>
  )
}

export function SheetSection() {
  return (
    <KitSection
      name="Sheet"
      purpose="A panel from the edge for detail you read without leaving the page: a trade in Activity, your approvals, an automation's settings."
      source="@bluechip/ui/components/sheet"
      usedIn={["activity", "automations", "intents"]}
    >
      <StateSwitch
        label="Side"
        states={(["right", "bottom", "left"] as const).map((side) => ({
          label: side === "right" ? "Right (desktop)" : side === "bottom" ? "Bottom (phone)" : "Left (menu)",
          render: () => (
            <InContext className="flex justify-center">
              <Sheet>
                <SheetTrigger render={<Button variant="secondary" />}>
                  Open the trade<Icon name="arrow-right" size={16} />
                </SheetTrigger>
                <SheetContent side={side}>
                  <SheetHeader>
                    <div className="flex items-center gap-3">
                      <TickerChip symbol="NVDA" size="lg" />
                      <div className="grid gap-0.5">
                        <SheetTitle>Bought $150.00 of Nvidia</SheetTitle>
                        <SheetDescription>0.8268 shares at $181.42</SheetDescription>
                      </div>
                    </div>
                  </SheetHeader>
                  <SheetBody>
                    <div className="flex items-center gap-2.5">
                      <AgentAvatar agentId="tech-picker" size="sm" />
                      <span className="text-body-sm">By Tech picker, inside its limits</span>
                      <StatusPill tone="positive" className="ml-auto">Filled</StatusPill>
                    </div>
                    <LimitList to={3} />
                  </SheetBody>
                  <SheetFooter>
                    <SheetClose render={<Button variant="secondary" />}>Done</SheetClose>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Detail or a short edit that keeps the page behind it in view. The web app opens sheets from the right on desktop and the bottom on phones."
        props={[
          ["side", "right (default), left, top, bottom."],
          ["SheetHeader, SheetBody, SheetFooter", "Title and line, scrolling content, actions."]
        ]}
        copy={["Its title is what you opened, in the list's own words (“Bought $150.00 of Nvidia”)."]}
      />
    </KitSection>
  )
}

export function DrawerSection() {
  return (
    <KitSection
      name="Drawer"
      purpose="A bottom sheet you swipe down to dismiss, made for phones. Not used in the web app yet: its phone sheets are Sheet from the bottom."
      source="@bluechip/ui/components/drawer"
      usedIn={[]}
    >
      <InContext frame="phone" className="flex justify-center">
        <Drawer>
          <DrawerTrigger render={<Button />}>
            <Icon name="approvals" size={16} />Review the trade
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Approve this trade?</DrawerTitle>
              <DrawerDescription>
                Tech picker wants to buy $150.00 of{" "}
                <TickerChip symbol="NVDA" size="sm" />. It's over its $100 limit, so it needs your approval.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <DrawerClose render={<Button size="lg" />}>
                <Icon name="face-id" size={18} />Approve with Face ID
              </DrawerClose>
              <DrawerClose render={<Button variant="ghost" />}>Decline</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </InContext>
      <UsageNote
        when="A phone-only decision you can swipe away. Prefer Sheet, which the web app uses on every size."
        props={[["DrawerHeader, DrawerFooter", "Title and line, then the actions stacked full width."]]}
      />
    </KitSection>
  )
}
