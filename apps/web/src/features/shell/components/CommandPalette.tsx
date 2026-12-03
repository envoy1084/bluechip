import {
  Command,
  CommandDialog,
  CommandDialogContent,
  CommandEmpty,
  CommandFooter,
  CommandInput,
  CommandItem,
  CommandKey,
  CommandList,
  CommandShortcut
} from "@bluechip/ui/components/command"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { formatForDisplay } from "@tanstack/react-hotkeys"
import { useNavigate } from "@tanstack/react-router"
import { feedbackDialogAtom } from "../../../atoms/feedback.ts"
import { type Page, PAGES, PALETTE_HOTKEY } from "../model/navigation.ts"

const HELP = { to: "/help", label: "Help", icon: "help" } as const

// Not a page: it opens the feedback dialog over the one you're on.
const FEEDBACK = { to: "#feedback", label: "Send feedback", icon: "flag" } as const

/** ⌘K anywhere on a signed-in page: jump to any page by typing its name, or send feedback. */
export function CommandPalette() {
  const navigate = useNavigate()
  const askFeedback = useAtomSet(feedbackDialogAtom)
  const go = (page: Page | typeof HELP | typeof FEEDBACK) => {
    if (page.to === FEEDBACK.to) return askFeedback({ kind: null, about: {}, rating: null })
    void navigate({ to: page.to, params: { conversationId: undefined } })
  }

  return (
    <CommandDialog hotkey={PALETTE_HOTKEY}>
      <CommandDialogContent>
        <Command items={[...PAGES, HELP, FEEDBACK]}>
          <CommandInput placeholder="Go to…" aria-label="Search bluechip" hint="esc" />
          <CommandEmpty>Nothing matches that.</CommandEmpty>
          <CommandList>
            {(page: Page | typeof HELP | typeof FEEDBACK) => (
              <CommandItem
                key={page.to}
                value={page}
                onClick={() => go(page)}
              >
                <Icon name={page.icon} />
                <span className="flex-1">{page.label}</span>
                {"hotkey" in page && page.hotkey !== undefined ?
                  <CommandShortcut>{formatForDisplay(page.hotkey)}</CommandShortcut> :
                  null}
              </CommandItem>
            )}
          </CommandList>
          <CommandFooter>
            <span>
              <CommandKey>↑</CommandKey>
              <CommandKey>↓</CommandKey>Move
            </span>
            <span>
              <CommandKey>↵</CommandKey>Open
            </span>
          </CommandFooter>
        </Command>
      </CommandDialogContent>
    </CommandDialog>
  )
}
