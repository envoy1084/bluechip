import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/** A thumb on an answer: up, down, or none yet. */
export type AnswerRatingValue = "up" | "down" | null

/**
 * Two quiet thumbs under one of bluechip's answers: was it good or not. The one chosen stays filled in, and both stay
 * still while it's being sent. Down usually asks what went wrong next (`onRate` decides).
 *
 * **Example** (Under an answer)
 *
 * ```tsx
 * import { AnswerRating } from "@bluechip/ui/bluechip/answer-rating"
 *
 * <AnswerRating value={null} onRate={(rating) => send(rating)} />
 * ```
 *
 * @stability unstable
 * @category components
 * @since 0.0.0
 */
export function AnswerRating(
  { value, onRate, sending = false, className }: Readonly<{
    value: AnswerRatingValue
    onRate: (rating: "up" | "down") => void
    sending?: boolean
    className?: string
  }>
) {
  const thumb = (rating: "up" | "down", label: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={value === rating}
      disabled={sending}
      onClick={() => onRate(rating)}
      className={cn(
        "grid size-7 cursor-pointer place-items-center rounded-full text-g-400 transition-colors duration-fast",
        "ease-brand hover:bg-g-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-blue",
        "disabled:cursor-default disabled:opacity-60 aria-pressed:text-blue"
      )}
    >
      <Icon name={rating === "up" ? "thumbs-up" : "thumbs-down"} size={14} />
    </button>
  )

  return (
    <fieldset data-slot="answer-rating" aria-label="Rate this answer" className={cn("flex gap-0.5", className)}>
      {thumb("up", "Good answer")}
      {thumb("down", "Not a good answer")}
    </fieldset>
  )
}
