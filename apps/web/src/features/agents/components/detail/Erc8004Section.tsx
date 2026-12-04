import type { Agent } from "@bluechip/domain/agents/Agent"
import { Forbidden } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import type { AgentProfile } from "@bluechip/domain/names/AgentName"
import { registrationUriOf } from "@bluechip/domain/names/Erc8004"
import { Erc8004Row } from "@bluechip/ui/bluechip/erc8004"
import { useAtomRefresh, useAtomSet } from "@effect/atom-react/Hooks"
import { useState } from "react"
import { useInterval } from "usehooks-ts"
import { agentProfileAtom, listOnErc8004Atom } from "../../../../atoms/names.ts"
import { useAgentSeed } from "../../../../hooks/useAgentSeed.ts"
import { apiOrigin } from "../../../../lib/api/origin.ts"
import { LISTING_EXPLAINER, listingTokenUrl } from "../../../../lib/erc8004.ts"
import { type PasskeyProblem, passkeyProblem } from "../../../../lib/passkeyProblem.ts"

// Once sent, the listing lands within seconds: look again this often until the profile shows it.
const LOOK_AGAIN_MS = 3000

/**
 * The agent on ERC-8004: listed (its id, the token and its registration file, and whether ENSIP-25 verifies it), or
 * List on ERC-8004 with one Face ID while it's public. Nothing while it's private and unlisted.
 */
export function Erc8004Section({ agent, label, profile }: Readonly<{
  agent: Agent
  label: string
  profile: AgentProfile
}>) {
  const list = useAtomSet(listOnErc8004Atom, { mode: "promise" })
  const refresh = useAtomRefresh(agentProfileAtom(label))
  const { seedOf } = useAgentSeed()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [notOffered, setNotOffered] = useState(false)
  const [problem, setProblem] = useState<PasskeyProblem | undefined>(undefined)

  const listing = profile.erc8004
  useInterval(refresh, sent && listing === null ? LOOK_AGAIN_MS : null)
  if (listing === null && !profile.public) return null

  const start = async () => {
    setBusy(true)
    setProblem(undefined)
    await list({ agentId: agent.id, requestId: RequestId.make(crypto.randomUUID()) }).then(
      () => setSent(true),
      (error: unknown) => error instanceof Forbidden ? setNotOffered(true) : setProblem(passkeyProblem(error))
    ).finally(() => setBusy(false))
  }

  return (
    <Erc8004Row
      status={listing !== null ? "listed" : notOffered ? "notOffered" : sent ? "listing" : "notListed"}
      {...(listing === null ?
        {} :
        {
          listing: {
            agentId: listing.agentId,
            active: listing.active,
            ensip25: listing.ensip25,
            tokenHref: listingTokenUrl(listing) ?? undefined,
            fileHref: registrationUriOf(apiOrigin, seedOf(agent.id))
          }
        })}
      explainer={LISTING_EXPLAINER}
      busy={busy}
      problem={problem === undefined ? undefined : { text: problem.text, quiet: problem.cancelled }}
      onList={() => void start()}
    />
  )
}
