// An answer arriving as the web's stream does: its text a few characters at a time, then done; stopping keeps what came.
import { ChatMessage } from "@bluechip/ui/bluechip/chat-message"
import { ChatNotice } from "@bluechip/ui/bluechip/chat-notice"
import { type ReactNode, useEffect, useRef, useState } from "react"

/** `text` revealed a few characters at a time while `playing`; it keeps its place when paused. */
function useStream(text: string, playing: boolean) {
  const [length, setLength] = useState(0)
  const done = length >= text.length

  useEffect(() => {
    if (!playing || done) return
    const timer = setInterval(() => {
      setLength((shown) => Math.min(shown + 5, text.length))
    }, 28)
    return () => clearInterval(timer)
  }, [text, playing, done])

  return { shown: text.slice(0, length), done }
}

/** bluechip's answer streaming in, then done; `stopped` ends it where it is, with the notice saying so. */
export function StreamedAnswer({ text, stopped = false, toolCalls, attachments, onDone }: {
  readonly text: string
  readonly stopped?: boolean
  readonly toolCalls?: ReactNode
  readonly attachments?: ReactNode
  readonly onDone?: () => void
}) {
  const { shown, done } = useStream(text, !stopped)
  const told = useRef(false)

  // Told once: an earlier answer re-rendering must not end the one now on its way.
  useEffect(() => {
    if (!done || told.current) return
    told.current = true
    onDone?.()
  }, [done, onDone])

  return (
    <div className="grid gap-2">
      <ChatMessage
        from="bluechip"
        {...(shown === "" ? {} : { text: shown })}
        status={done || stopped ? "done" : "streaming"}
        toolCalls={toolCalls}
        {...(done ? { attachments } : {})}
      />
      {stopped && !done ? <ChatNotice icon="stop" quiet>You stopped this answer.</ChatNotice> : null}
    </div>
  )
}

const REPLY = [
  "Nimbus can still spend **$150** of its $250 today, at most $100 a trade.",
  "",
  "Tell me the stock and the amount, and I'll prepare the trade for your Face ID."
].join("\n")

interface Turn {
  readonly id: number
  readonly ask: string
  readonly stopped: boolean
}

/** The turns you send from a composer, each answered in a stream; Stop ends the one on its way. `first` starts it. */
export function useTurns(first: string | null = null) {
  const [turns, setTurns] = useState<ReadonlyArray<Turn>>(first === null ? [] : [{ id: 0, ask: first, stopped: false }])
  const [answering, setAnswering] = useState(first !== null)

  const send = (ask: string) => {
    setTurns((sent) => [...sent, { id: sent.length, ask, stopped: false }])
    setAnswering(true)
  }
  const stop = () => {
    setTurns((sent) => sent.map((turn, index) => index === sent.length - 1 ? { ...turn, stopped: true } : turn))
    setAnswering(false)
  }
  const finish = () => setAnswering(false)

  const view = turns.map((turn) => (
    <div key={turn.id} className="grid gap-5">
      <ChatMessage from="you" text={turn.ask} />
      <StreamedAnswer text={REPLY} stopped={turn.stopped} onDone={finish} />
    </div>
  ))

  return { view, answering, send, stop }
}
