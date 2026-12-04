import type { ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { cn } from "../lib/cn.ts"

export interface ProfileHeaderProps {
  /** The header image's URL: wide art, 3 to 1. */
  readonly header?: string
  /** The avatar's URL: square art, drawn over the header's lower edge. */
  readonly avatar?: string
  /** Who it is: a name. */
  readonly title?: ReactNode
  /** One line under the title. */
  readonly subtitle?: ReactNode
  /** Beside the title: a status pill. */
  readonly aside?: ReactNode
  /** Under the subtitle: when it's locked until, and the like. */
  readonly children?: ReactNode
  /** `loading` while the profile is read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

/**
 * The top of a public profile: its header art full width, the avatar overlapping its lower edge, then who it is.
 * The art is pixel art, so it's scaled without smoothing.
 */
export function ProfileHeader(
  { header, avatar, title, subtitle, aside, children, state = "ready", className }: ProfileHeaderProps
) {
  const loading = state === "loading"

  return (
    <section
      data-slot="profile-header"
      data-state={state}
      aria-busy={loading || undefined}
      className={cn("overflow-hidden rounded-xl bg-white shadow-e2", className)}
    >
      <div className="aspect-[3/1] w-full bg-g-50">
        {loading || header === undefined ? <SkeletonBlock className="size-full rounded-none" /> : (
          <img
            src={header}
            alt=""
            className="size-full object-cover [image-rendering:pixelated]"
          />
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-5 pb-5 sm:px-7 sm:pb-6">
        <div className="-mt-10 size-20 overflow-hidden rounded-2xl bg-white p-1 shadow-e3 sm:-mt-14 sm:size-28">
          {loading || avatar === undefined ?
            <SkeletonBlock className="size-full rounded-xl" /> :
            <img src={avatar} alt="" className="size-full rounded-xl [image-rendering:pixelated]" />}
        </div>
        {loading ?
          (
            <div className="grid gap-2">
              <SkeletonBlock className="h-7 w-64 max-w-full rounded-sm" />
              <SkeletonBlock className="h-4 w-40 rounded-sm" />
            </div>
          ) :
          (
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="flex max-w-full min-w-0 text-[24px] leading-tight font-semibold tracking-[-0.03em] sm:text-[28px]">
                  {title}
                </h1>
                {aside}
              </div>
              {subtitle === undefined ? null : <p className="text-body-sm text-g-600">{subtitle}</p>}
              {children}
            </div>
          )}
      </div>
    </section>
  )
}
