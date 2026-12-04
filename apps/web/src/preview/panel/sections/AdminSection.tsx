// The panel's Admin tab: who the admin console sees signed in, how its passkey steps end, and its feedback inbox. The
// console's pages are in the Go to tab.
import { allFeedback } from "../../world/feedback.ts"
import { emptyFeedback } from "../actions/admin.ts"
import { Act, Group, Row, Segmented, usePreview } from "../controls.tsx"

export function AdminSection() {
  const store = usePreview()
  const waiting = allFeedback().filter((item) => item.status === "new").length

  return (
    <>
      <Group
        title="Console session"
        hint="Support may only look: every change is refused. Signed out, the console sends you to sign in. An open console page loads again."
      >
        <Segmented
          value={store.settings.admin}
          options={[
            { value: "admin", label: "Admin" },
            { value: "support", label: "Support" },
            { value: "signedOut", label: "Signed out" }
          ]}
          onChange={(session) => {
            store.setAdmin(session)
            // The console reads its session once per load.
            if (window.location.pathname.startsWith("/admin")) window.location.reload()
          }}
        />
      </Group>
      <Group title="Admin passkey" hint="How signing in and an invite's passkey end, after Face ID (Network tab).">
        <Row label="The server">
          <Segmented
            value={store.settings.adminPasskey}
            options={[
              { value: "accepted", label: "Accepts it" },
              { value: "refused", label: "Refuses it" }
            ]}
            onChange={(mode) => store.setAdminPasskey(mode)}
          />
        </Row>
      </Group>
      <Group title="Feedback inbox" hint={`${allFeedback().length} in the inbox, ${waiting} new.`}>
        <div className="flex flex-wrap gap-2">
          <Act tone="danger" onClick={() => store.act(emptyFeedback())}>Empty the inbox</Act>
        </div>
      </Group>
    </>
  )
}
