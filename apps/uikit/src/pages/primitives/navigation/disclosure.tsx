import { Logo } from "@bluechip/ui/bluechip/logo"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@bluechip/ui/components/accordion"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@bluechip/ui/components/collapsible"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerClassName
} from "@bluechip/ui/components/navigation-menu"
import { Icon } from "@bluechip/ui/icons/icon"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AGENTS } from "../examples.ts"
import { LimitList } from "../limit-list.tsx"

const QUESTIONS = [
  [
    "Can an agent take my money?",
    "No. An agent can only trade the stocks you allow, inside its limits, and Base checks every trade it sends. It can never send money out of your account or change its own limits; changing them takes your Face ID."
  ],
  [
    "What happens when the market is closed?",
    "Chainlink's prices pause on weekends and holidays. Agents set not to trade on paused prices wait until they move again; the others trade with a tighter price limit."
  ],
  [
    "What if I lose my phone?",
    "Passkeys synced by your phone's keychain work on your other devices. If you lose every one, your recovery key can recover the account on a new device after a 48-hour wait that you can cancel."
  ]
] as const

export function AccordionSection() {
  return (
    <KitSection
      name="Accordion"
      purpose="Stacked questions that open in place: the landing's questions and answers."
      source="@bluechip/ui/components/accordion"
      usedIn={["landing"]}
    >
      <InContext frame="page" className="p-6">
        <Accordion defaultValue={["Can an agent take my money?"]}>
          {QUESTIONS.map(([question, answer]) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger>{question}</AccordionTrigger>
              <AccordionContent>{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </InContext>
      <UsageNote
        when="Questions and long reference text that most people skim. Settings people change belong on the page."
        props={[
          ["defaultValue", "The items open at first, by value."],
          ["multiple", "Lets several stay open."]
        ]}
        copy={["Questions as people ask them (“What if I lose my phone?”); answers start with the answer (“No.”)."]}
      />
    </KitSection>
  )
}

export function CollapsibleSection() {
  return (
    <KitSection
      name="Collapsible"
      purpose="Shows or hides one block: an agent's fine-tuning limits, what changed in a renewal."
      source="@bluechip/ui/components/collapsible"
      usedIn={["agents", "automations"]}
    >
      <StateSwitch
        states={[{ label: "Closed", open: false }, { label: "Open", open: true }].map(({ label, open }) => ({
          label,
          render: () => (
            <InContext frame="sheet" className="bg-g-50">
              <Collapsible defaultOpen={open} className="overflow-hidden rounded-lg bg-white shadow-e1">
                <CollapsibleTrigger className="group/adv flex w-full cursor-pointer items-center justify-between gap-2 px-[18px] py-3.5 text-left hover:bg-g-50">
                  <span className="grid gap-0.5">
                    <span className="text-[14px] font-semibold">Fine-tuning</span>
                    <span className="text-label text-g-500">
                      Price checks, slippage and trades a day. Most people leave these.
                    </span>
                  </span>
                  <Icon
                    name="chevron-down"
                    size={16}
                    className="text-g-500 transition-transform duration-base ease-brand group-data-panel-open/adv:rotate-180"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="border-t border-g-100 px-[18px]">
                    <LimitList from={2} to={7} />
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Detail most people leave alone, under a title that says what's inside. Opens on its own when it holds a problem."
        props={[
          ["open / onOpenChange", "Controlled, to open it when a field inside it has a problem."],
          ["CollapsibleTrigger", "The whole header; a chevron turns with group-data-panel-open."]
        ]}
      />
    </KitSection>
  )
}

export function NavigationMenuSection() {
  return (
    <KitSection
      name="Navigation menu"
      purpose="Site navigation with panels that open on hover or press; Esc closes and returns focus. Not used in the web app yet: the landing's bar is plain links."
      source="@bluechip/ui/components/navigation-menu"
      usedIn={[]}
    >
      <InContext frame="page" className="min-h-[360px]">
        <div className="flex h-[60px] items-center gap-4 border-b border-ink/6 bg-white pr-4 pl-5">
          <Logo size={22} className="max-sm:hidden" />
          <NavigationMenu className="mr-auto">
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>Agents</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <div className="grid w-[min(420px,calc(100vw-32px))] gap-0.5 sm:grid-cols-2">
                    {AGENTS.map((agent) => (
                      <NavigationMenuLink key={agent.id} href="#navigation-menu">
                        <span className="grid size-[30px] shrink-0 place-items-center rounded-sm bg-blue-50 text-blue">
                          <Icon name={agent.icon} size={18} />
                        </span>
                        <span className="grid gap-px">
                          <strong className="text-[13.5px] font-semibold">{agent.name}</strong>
                          <span className="text-label-sm leading-snug text-g-500">{agent.says}</span>
                        </span>
                      </NavigationMenuLink>
                    ))}
                  </div>
                </NavigationMenuContent>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink href="#navigation-menu" className={navigationMenuTriggerClassName}>
                  Help
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </div>
        <p className="p-8 text-body-sm text-g-600">Hover Agents, or Tab to it and press Enter.</p>
      </InContext>
      <UsageNote
        when="A public site with sections worth a preview. The app uses the sidebar."
        props={[["navigationMenuTriggerClassName", "Makes a plain link look like a trigger beside the others."]]}
      />
    </KitSection>
  )
}
