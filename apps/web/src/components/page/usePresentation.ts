import { type MouseEvent, type RefObject, useEffect, useRef, useState } from 'react'

/** Keep the same reader mounted so live diagrams and calculator inputs survive presenting. */
export function usePresentation(reader: RefObject<HTMLDivElement | null>, pageId?: string) {
  const [presenting, setPresenting] = useState<string>()
  const active = !!pageId && presenting === pageId
  const exitButton = useRef<HTMLButtonElement>(null)

  const opener = useRef<HTMLButtonElement | null>(null)
  function start(event: MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget
    setPresenting(pageId)
    // The viewport layout also works in browsers that block or lack fullscreen.
    reader.current?.requestFullscreen?.().catch(() => {})
  }

  useEffect(() => {
    const element = reader.current
    if (!active || !element) return
    const previous = opener.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const background: HTMLElement[] = []
    for (
      let node: HTMLElement = element;
      node.parentElement && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement.children) {
        if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert) {
          sibling.inert = true
          background.push(sibling)
        }
      }
    }
    exitButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPresenting(undefined)
      // The global search dialog can escape inert ancestors and cover the projected page.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const changed = () => {
      if (!document.fullscreenElement) setPresenting(undefined)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('fullscreenchange', changed)
      for (const sibling of background) sibling.inert = false
      document.body.style.overflow = overflow
      const restore = () => previous?.focus({ preventScroll: true })
      if (document.fullscreenElement === element) void document.exitFullscreen().then(restore, restore)
      else restore()
    }
  }, [active, reader])

  return { active, start, exitButton, stop: () => setPresenting(undefined) }
}
