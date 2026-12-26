import type { ReadingPlace } from '@nc/shared'
import { useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { studyKeys } from '../../lib/queryKeys'
import { CloseIcon } from '../Icons'

/** How long a heading must stay the one being read before it is remembered: scrolling past it to a link is not reading. */
export const READING_DWELL_MS = 3000

/** The heading a reader is under: the last one whose top is above this share of the window. */
const READING_LINE = 0.35

function headingsIn(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>('h2[id], h3[id]'))
}

function currentHeading(root: HTMLElement): string | null {
  const line = window.innerHeight * READING_LINE
  let current: string | null = null
  for (const h of headingsIn(root)) {
    if (h.getBoundingClientRect().top > line) break
    current = h.id
  }
  return current
}

/**
 * Remembers where the student reads a page: the heading they stay under for {@link READING_DWELL_MS}. Only after
 * they scroll, tap or press a key themselves, so opening a page, Back restoring a scroll position or a link jumping
 * to a heading does not move their place. `remembered` is the place the server already has.
 */
export function useTrackReadingPlace(
  pageId: string,
  root: RefObject<HTMLElement | null>,
  active: boolean,
  remembered: string | null | undefined,
) {
  const qc = useQueryClient()
  const saved = useRef<string | null | undefined>(remembered)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another page starts from its own remembered place
  useEffect(() => {
    saved.current = remembered
  }, [pageId, remembered])
  useEffect(() => {
    if (!active) return
    let engaged = false
    let pending: string | null | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    const save = (headingId: string | null) => {
      if (headingId === saved.current) return
      saved.current = headingId
      api.pages
        .place(pageId, headingId)
        .then(() => qc.invalidateQueries({ queryKey: studyKeys.where }))
        .catch(() => {})
    }
    const check = () => {
      frame = 0
      const el = root.current
      if (!engaged || !el) return
      const now = currentHeading(el)
      if (now === pending) return
      pending = now
      clearTimeout(timer)
      timer = setTimeout(() => save(now), READING_DWELL_MS)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    const engage = () => {
      engaged = true
      onScroll()
    }
    const intents = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    for (const e of intents) window.addEventListener(e, engage, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      for (const e of intents) window.removeEventListener(e, engage)
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [pageId, root, active, qc])
}

/**
 * “Continue at …”: offered when the page opens away from where the student was last reading, and gone once that
 * heading is on screen. One tap scrolls there.
 */
export function ContinueReading({
  place,
  root,
  onGo,
}: {
  place: ReadingPlace
  root: RefObject<HTMLElement | null>
  onGo: (heading: HTMLElement) => void
}) {
  const { t } = useTranslation()
  const [heading, setHeading] = useState<HTMLElement | null>(null)
  const [hidden, setHidden] = useState(false)
  const [below, setBelow] = useState(true)
  useEffect(() => {
    // Wait for the page's content (and any restored scroll position) before deciding.
    const frame = requestAnimationFrame(() => {
      const el = root.current?.querySelector<HTMLElement>(`[id="${CSS.escape(place.headingId)}"]`) ?? null
      setHeading(el)
    })
    return () => cancelAnimationFrame(frame)
  }, [place.headingId, root])
  useEffect(() => {
    if (!heading) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setHidden(true)
      else setBelow((entry?.boundingClientRect.top ?? 1) > 0)
    })
    observer.observe(heading)
    return () => observer.disconnect()
  }, [heading])
  if (!heading || hidden) return null
  return (
    <div
      role="region"
      aria-label={t('page.continueAt', { heading: place.title })}
      className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-lg print:hidden"
    >
      <button
        type="button"
        onClick={() => {
          setHidden(true)
          onGo(heading)
        }}
        className="flex min-h-10 min-w-0 cursor-pointer items-center gap-2 rounded-full border-0 bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
      >
        <span aria-hidden="true">{below ? '↓' : '↑'}</span>
        <span className="min-w-0 truncate">{t('page.continueAt', { heading: place.title })}</span>
      </button>
      <button
        type="button"
        aria-label={t('page.continueDismiss')}
        title={t('page.continueDismiss')}
        onClick={() => setHidden(true)}
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-muted hover:bg-line-soft hover:text-ink"
      >
        <CloseIcon size={16} />
      </button>
    </div>
  )
}
