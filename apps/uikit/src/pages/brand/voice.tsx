import { Alert, AlertAction, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Toaster } from "@bluechip/ui/components/toast"
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { CopyIcon } from "@bluechip/ui/icons/copy-icon"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitPage, KitSection } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { BANNED, LEGAL, type Moment, MOMENTS, PRINCIPLES, REWRITES, WORDS } from "./voice/content.ts"
import { PatternsSection } from "./voice/patterns.tsx"

function MomentCard({ moment }: { readonly moment: Moment }) {
  const [first, ...rest] = moment.actions
  const actions = (
    <>
      {rest.map((label) => <Button key={label} variant="ghost" size="sm">{label}</Button>)}
      {first === undefined ?
        null :
        <Button size="sm" variant={moment.look === "destructive" ? "secondary" : "primary"}>{first}</Button>}
    </>
  )

  return (
    <div className="grid gap-3">
      <InContext frame="phone">
        {moment.look === "empty" ?
          (
            <Empty size="sm">
              <EmptyTitle>{moment.title}</EmptyTitle>
              <EmptyDescription>{moment.body}</EmptyDescription>
              <EmptyContent className="flex flex-wrap justify-center gap-2">{actions}</EmptyContent>
            </Empty>
          ) :
          (
            <Alert variant={moment.look} icon={moment.icon}>
              <AlertTitle>{moment.title}</AlertTitle>
              <AlertDescription>{moment.body}</AlertDescription>
              {moment.actions.length === 0 ? null : <AlertAction>{actions}</AlertAction>}
            </Alert>
          )}
      </InContext>
      <p className="text-body-sm text-g-600">{moment.tone}</p>
    </div>
  )
}

function WordList() {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const found = WORDS.filter((row) => needle === "" || row.join(" ").toLowerCase().includes(needle))

  return (
    <div className="grid gap-3">
      <InputGroup className="max-w-[320px] bg-white">
        <Icon name="search" size={16} />
        <InputGroupInput
          type="search"
          aria-label="Filter the word list"
          placeholder="Filter, like gas or session"
          value={query}
          onValueChange={setQuery}
          autoComplete="off"
        />
      </InputGroup>
      <div className="overflow-hidden rounded-lg bg-white shadow-e1">
        <table className="w-full border-collapse text-body-sm">
          <thead>
            <tr className="bg-g-50 text-left text-caption font-semibold text-g-500">
              <th scope="col" className="border-b border-g-100 px-4 py-2.5">Engineering word</th>
              <th scope="col" className="border-b border-g-100 px-4 py-2.5">What we say</th>
            </tr>
          </thead>
          <tbody>
            {found.map(([engineering, say]) => (
              <tr key={engineering} className="border-b border-g-100 last:border-0">
                <td className="px-4 py-2.5 text-g-500 line-through decoration-g-300">{engineering}</td>
                <td className="px-4 py-2.5 font-[550] text-ink">{say}</td>
              </tr>
            ))}
            {found.length === 0 ?
              (
                <tr>
                  <td colSpan={2} className="px-4 py-4 text-center text-g-500">No word matches. Add it here first.</td>
                </tr>
              ) :
              null}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function LegalLine({ name, line }: { readonly name: string; readonly line: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <li className="flex items-start gap-3 rounded-lg bg-white p-4 shadow-e1">
      <span className="grid flex-1 gap-1">
        <span className="text-caption font-semibold text-g-500">{name}</span>
        <span className="text-body-sm text-ink">{line}</span>
      </span>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={`Copy the ${name.toLowerCase()} line`}
        onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(true), () => setCopied(false))}
        onBlur={() => setCopied(false)}
      >
        <CopyIcon copied={copied} />
      </Button>
    </li>
  )
}

function Rewrites() {
  const [all, setAll] = useState<"before" | "after">("after")
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())

  return (
    <div className="grid gap-3">
      <ToggleGroup
        size="sm"
        aria-label="Show every line"
        value={[all]}
        onValueChange={(value) => {
          if (value[0] === "before" || value[0] === "after") {
            setAll(value[0])
            setFlipped(new Set())
          }
        }}
        className="justify-self-start"
      >
        <ToggleGroupItem value="before">Before</ToggleGroupItem>
        <ToggleGroupItem value="after">After</ToggleGroupItem>
      </ToggleGroup>
      <ul className="grid gap-2 md:grid-cols-2">
        {REWRITES.map(([where, before, after]) => {
          const shown = (all === "after") !== flipped.has(where)
          return (
            <li key={where} className="grid content-start gap-1.5 rounded-lg bg-white p-4 shadow-e1">
              <span className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-g-500">{where}</span>
                <Button
                  variant="ghost"
                  size="xs"
                  aria-pressed={shown}
                  onClick={() =>
                    setFlipped((current) => {
                      const next = new Set(current)
                      if (next.has(where)) next.delete(where)
                      else next.add(where)
                      return next
                    })}
                >
                  <Icon name="refresh" size={13} />
                  {shown ? "Show before" : "Show after"}
                </Button>
              </span>
              <p className={shown ? "text-body-sm text-ink" : "text-body-sm text-loss line-through decoration-loss/40"}>
                {shown ? after : before}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function VoicePage() {
  return (
    <KitPage title="Voice" intro="Talk like a friend who knows markets.">
      <Toaster />
      <KitSection name="Principles" purpose="Four, in this order." source="brand voice">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRINCIPLES.map(([name, rule, example], index) => (
            <li key={name} className="grid content-start gap-1.5 rounded-lg bg-white p-4 shadow-e1">
              <span className="text-caption font-semibold text-blue tabular-nums">0{index + 1}</span>
              <b className="text-title-3 font-semibold">{name}</b>
              <p className="text-body-sm text-g-600">{rule}</p>
              <p className="mt-1 rounded-md px-3 py-2 text-body-sm text-ink surface-well">{example}</p>
            </li>
          ))}
        </ol>
      </KitSection>

      <KitSection name="Tone by moment" purpose="One voice; the tone follows the moment." source="brand voice">
        <StateSwitch
          label="Moment"
          states={MOMENTS.map((moment) => ({ label: moment.label, render: () => <MomentCard moment={moment} /> }))}
        />
      </KitSection>

      <KitSection name="Word list" purpose="Engineering words stay in the engine." source="brand voice">
        <WordList />
      </KitSection>

      <PatternsSection />

      <KitSection name="Legal lines" purpose="Written once, reused word for word." source="apps/web/src/features/legal">
        <ul className="grid gap-2">
          {LEGAL.map(([name, line]) => <LegalLine key={name} name={name} line={line} />)}
        </ul>
      </KitSection>

      <KitSection name="Banned words" purpose="They promise what nobody can." source="brand voice">
        <ul className="flex flex-wrap gap-2">
          {BANNED.map((word) => (
            <li key={word} className="rounded-full bg-loss-wash px-3 py-1 text-label text-loss line-through">{word}</li>
          ))}
        </ul>
      </KitSection>

      <KitSection name="Rewrites" purpose="Before and after; flip one or all." source="brand voice">
        <Rewrites />
      </KitSection>
    </KitPage>
  )
}
