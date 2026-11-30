import { useIntersectionObserver } from "usehooks-ts"

/**
 * Whether the element given `ref` is on screen. With `once`, it stays true after the first time, for entrances that
 * play once; without, it follows the element in and out, for demos that should only run while someone can see them.
 * Entrances wait until the element is a little way above the bottom edge.
 */
export const useInView = (
  { once = true, margin = "0px 0px -12% 0px" }: { readonly once?: boolean; readonly margin?: string } = {}
) => useIntersectionObserver({ freezeOnceVisible: once, rootMargin: margin })
