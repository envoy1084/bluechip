import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Badge } from "@bluechip/ui/components/badge"
import { Button } from "@bluechip/ui/components/button"
import { Kbd, KbdGroup } from "@bluechip/ui/components/kbd"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

export function AlertSection() {
  return (
    <KitSection
      name="Alert"
      purpose="A message in the page that stays until it's resolved: what happened, then what to do, with the action beside it."
      source="@bluechip/ui/components/alert"
      usedIn={["agents", "assistant", "auth", "automations", "funding", "recover", "security", "stocks"]}
    >
      <InContext frame="page" className="grid gap-4 p-5">
        <b className="text-title-2 font-semibold">Tech picker</b>
        <Alert variant="info" icon="hand">
          <AlertTitle>2 trades wait for your approval</AlertTitle>
          <AlertDescription>
            They're over what this agent may do alone, so it sends nothing until you approve or decline with Face ID.
          </AlertDescription>
          <AlertAction>
            <Button size="sm">Review</Button>
          </AlertAction>
        </Alert>
      </InContext>
      <StateSwitch
        label="Variant"
        states={[
          {
            label: "Info",
            render: () => (
              <InContext>
                <Alert icon="clock">
                  <AlertTitle>Tech picker's new rules are on their way</AlertTitle>
                  <AlertDescription>
                    Base takes a couple of seconds. It keeps its old rules until they land.
                  </AlertDescription>
                </Alert>
              </InContext>
            )
          },
          {
            label: "Success",
            render: () => (
              <InContext>
                <Alert variant="success">
                  <AlertTitle>Tech picker's new rules are locked</AlertTitle>
                  <AlertDescription>They apply to its next trade.</AlertDescription>
                  <AlertAction>
                    <Button variant="ghost" size="sm">Done</Button>
                  </AlertAction>
                </Alert>
              </InContext>
            )
          },
          {
            label: "Warning",
            render: () => (
              <InContext>
                <Alert variant="warning" icon="unlock">
                  <AlertTitle>Tech picker isn't locked yet</AlertTitle>
                  <AlertDescription>
                    It can't trade until you lock its rules with Face ID. Nothing has been sent to Base.
                  </AlertDescription>
                  <AlertAction>
                    <Button size="sm">
                      <Icon name="face-id" size={14} />Lock with Face ID
                    </Button>
                  </AlertAction>
                </Alert>
              </InContext>
            )
          },
          {
            label: "Destructive",
            render: () => (
              <InContext>
                <Alert variant="destructive">
                  <AlertTitle>We couldn't delete that memory</AlertTitle>
                  <AlertDescription>Nothing changed. Check your connection and try again.</AlertDescription>
                </Alert>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Something about this page you should know or act on, kept until it's resolved or dismissed. After a press with no place on the page, use a toast."
        props={[
          ["variant", "info (default), success, warning, destructive."],
          ["icon", "Replaces the variant's icon with one that says what it's about (hand, unlock, hourglass, clock)."],
          ["AlertAction", "One or two buttons on the right, stacked under on phones."]
        ]}
        copy={[
          "The title says what's true now, about the thing by name: “Tech picker isn't locked yet”.",
          "The line says what follows and what didn't happen: “Nothing has been sent to Base.”"
        ]}
      />
    </KitSection>
  )
}

export function BadgeSection() {
  return (
    <KitSection
      name="Badge"
      purpose="A small label for a kind or a count, like the Paper badge beside the logo on paper money. A state with a dot is a StatusPill."
      source="@bluechip/ui/components/badge"
      usedIn={["shared PaperBadge", "dev"]}
    >
      <InContext className="flex items-center gap-2">
        <span className="text-body font-[650] tracking-[-0.045em]">bluechip</span>
        <Badge variant="warning">Paper</Badge>
      </InContext>
      <StateSwitch
        label="Variant"
        states={[
          ["Default", <Badge key="d">New</Badge>],
          ["Secondary", <Badge key="s" variant="secondary">Sell only</Badge>],
          ["Outline", <Badge key="o" variant="outline">Draft</Badge>],
          ["Success", <Badge key="ok" variant="success">Connected</Badge>],
          ["Warning", <Badge key="w" variant="warning">Paper</Badge>],
          ["Destructive", <Badge key="x" variant="destructive">Offline</Badge>],
          ["Count", <Badge key="c" variant="count" aria-label="3 waiting">3</Badge>]
        ].map(([label, badge]) => ({
          label: String(label),
          render: () => <InContext className="flex items-center gap-2">{badge}</InContext>
        }))}
      />
      <UsageNote
        when="A tag that doesn't change while you look. Where a trade, an agent or an automation stands is a StatusPill, with the words from the web app's maps."
        props={[["variant", "default, secondary, outline, success, warning, destructive, count."]]}
        copy={["One or two words. A count carries an aria-label in words."]}
      />
    </KitSection>
  )
}

export function KbdSection() {
  return (
    <KitSection
      name="Kbd"
      purpose="A key or a shortcut as it looks on the keyboard, like ⌘ ↵ on an automation's Save button."
      source="@bluechip/ui/components/kbd"
      usedIn={["automations"]}
    >
      <InContext className="flex flex-wrap items-center gap-3">
        <Button>
          Save automation
          <KbdGroup aria-hidden className="ml-1 hidden sm:inline-flex">
            <Kbd variant="inverse">⌘</Kbd>
            <Kbd variant="inverse">↵</Kbd>
          </KbdGroup>
        </Button>
        <Button variant="secondary">
          <Icon name="search" size={16} />Search
          <Kbd variant="inset" className="-mr-1 ml-0.5">/</Kbd>
        </Button>
        <span className="text-label-sm text-g-500">
          <KbdGroup>
            <Kbd>⌘</Kbd>
            <Kbd>B</Kbd>
          </KbdGroup>{" "}
          folds the sidebar
        </span>
      </InContext>
      <UsageNote
        when="Shortcuts shown where they help, hidden on phones. Inside a button it's aria-hidden: the button's name is enough."
        props={[["variant", "default on the page, inset on a secondary button, inverse on a primary one."]]}
      />
    </KitSection>
  )
}
