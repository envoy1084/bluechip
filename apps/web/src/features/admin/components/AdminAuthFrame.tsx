import { Logo } from "@bluechip/ui/bluechip/logo"
import type { ReactNode } from "react"

/** Admins' sign-in and enrollment: the lockup and one card in the middle, nothing linking into the app. */
export function AdminAuthFrame(
  { title, description, children }: Readonly<{ title: string; description: ReactNode; children: ReactNode }>
) {
  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_70%_40%_at_50%_0%,var(--color-blue-50),transparent_70%),var(--color-canvas)]">
      <header className="flex items-center gap-3 px-4 py-3 sm:px-7 sm:py-4">
        <Logo />
        <span className="rounded-full bg-ink px-2 py-0.5 text-caption-sm font-semibold text-white">Admin</span>
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <section className="grid w-full max-w-[420px] justify-items-center gap-4 rounded-[30px] bg-white/90 px-6 pt-8 pb-6 text-center shadow-e4">
          <h1 className="text-[24px] leading-[1.15] font-semibold tracking-[-0.03em]">{title}</h1>
          <p className="max-w-[36ch] text-[15px] text-g-600">{description}</p>
          <div className="mt-2 grid w-full gap-2.5">{children}</div>
        </section>
      </main>
    </div>
  )
}
