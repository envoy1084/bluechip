import { type RefObject, useLayoutEffect, useRef, useState } from "react"

/**
 * Where an element starts on the page, for a window virtualizer's `scrollMargin`. It's measured again whenever the
 * page's height changes, since something above the element that loads later moves it down.
 */
export const usePageTop = <E extends HTMLElement>(): readonly [RefObject<E | null>, number] => {
  const ref = useRef<E>(null)
  const [top, setTop] = useState(0)

  useLayoutEffect(() => {
    const measure = () => {
      if (ref.current !== null) setTop(ref.current.getBoundingClientRect().top + window.scrollY)
    }
    measure()

    // Measured on the next frame, so the move it makes isn't reported back to the same observation.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(document.body)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return [ref, top]
}
