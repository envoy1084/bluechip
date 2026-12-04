import type { ChannelLink, LinkCode } from "@bluechip/domain/channels/Channel"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { SettingsRow, SettingsSection } from "@bluechip/ui/layout/settings-section"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { channelLinksAtom, linkCodeAtom, unlinkAtom } from "../../atoms/notifications.ts"

const formatDay = (date: DateTime.Utc) =>
  DateTime.toDateUtc(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

/**
 * Telegram: the linked chats (unlink any), and linking one with a one-time code sent to the bot. Linking and
 * unlinking are security notifications on every channel.
 */
export function TelegramCard() {
  const links = useAtomValue(channelLinksAtom)
  const makeCode = useAtomSet(linkCodeAtom, { mode: "promise" })
  const [made, setCode] = useState<LinkCode | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const linked = AsyncResult.isSuccess(links) ? links.value.filter((link) => link.platform === "telegram") : []

  // A chat linked with the code (the live event refetches the list) ends the code's panel.
  const count = linked.length
  const [countAtCode, setCountAtCode] = useState(0)
  const code = made !== null && count <= countAtCode ? made : null

  return (
    <SettingsSection
      title="Telegram"
      description="The assistant and your notifications, in Telegram."
      illustration="plane"
      action={AsyncResult.isInitial(links) ?
        // While the chats are read, not a Link Telegram that may be wrong.
        <SkeletonBlock className="h-[30px] w-[130px] rounded-sm" /> :
        code === null ?
        (
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              setFailed(false)
              await makeCode({ params: { platform: "telegram" } }).then(
                (made) => {
                  setCountAtCode(count)
                  setCode(made)
                },
                () => setFailed(true)
              ).finally(() => setBusy(false))
            }}
          >
            <Icon name="link" size={14} />
            {linked.length === 0 ? "Link Telegram" : "Link another chat"}
          </Button>
        ) :
        undefined}
    >
      {linked.map((link) => <LinkedChat key={link.id} link={link} />)}
      {failed ?
        <p role="alert" className="py-3.5 text-[13px] text-g-600">We couldn't reach bluechip just now. Try again.</p> :
        null}
      {code === null ?
        null :
        (
          <div className="grid gap-3 py-4" data-testid="link-code">
            {code.deepLink === null ?
              <p className="text-[13.5px] text-g-600">Send this to bluechip's bot in a private chat.</p> :
              (
                <>
                  <p className="text-[13.5px] text-g-600">
                    Open bluechip's bot and tap Start: this chat links itself. The link works once, for 10 minutes.
                  </p>
                  <ButtonLink
                    size="sm"
                    className="justify-self-start"
                    render={<a href={code.deepLink} target="_blank" rel="noreferrer" aria-label="Open Telegram" />}
                  >
                    <Icon name="arrow-up-right" size={14} />Open Telegram
                  </ButtonLink>
                  <p className="text-[13px] text-g-500">
                    Telegram on another device? Send {code.bot ?? "the bot"} this message:
                  </p>
                </>
              )}
            <span className="flex items-center gap-2 justify-self-start">
              <span className="rounded-md bg-g-50 px-3 py-2 font-mono text-[15px] font-semibold tracking-[0.08em] shadow-[inset_0_0_0_1px_rgba(10,11,13,.06)]">
                /start {code.code}
              </span>
              <CopyButton text={`/start ${code.code}`} what="the message" size="md" />
            </span>
            <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setCode(null)}>
              Done
            </Button>
          </div>
        )}
    </SettingsSection>
  )
}

/** A linked chat, unlinked on its own: unlinking two at once sends both. */
function LinkedChat({ link }: Readonly<{ link: ChannelLink }>) {
  const unlink = useAtomSet(unlinkAtom(link.id), { mode: "promise" })
  const [busy, setBusy] = useState(false)

  return (
    <SettingsRow
      title={link.name === null ? "A Telegram chat" : `Telegram (${link.name})`}
      description={`Linked on ${formatDay(link.linkedAt)}.`}
    >
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true)
          unlink().then(
            () => setBusy(false),
            () => {
              setBusy(false)
              toast.error("The chat is still linked", { description: "Try again." })
            }
          )
        }}
      >
        Unlink
      </Button>
    </SettingsRow>
  )
}
