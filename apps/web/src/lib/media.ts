import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches now, updated when it changes (e.g. the window is resized or rotated). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** Tailwind's `md` breakpoint (48rem): below it the layout is the phone one. */
export const PHONE_QUERY = '(max-width: 47.99rem)'
