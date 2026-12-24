import { useMemo, useSyncExternalStore } from 'react'

/**
 * KaTeX is about a third of the code a page needs, so it comes on its own, after the page: until it is here (the first
 * formula of a visit only) formulas show as their LaTeX. A screen that will need it calls `loadKatex` early.
 */
type Katex = typeof import('katex')['default']
let katex: Katex | null = null
let loading: Promise<void> | undefined
const waiting = new Set<() => void>()

export function loadKatex(): Promise<void> {
  loading ??= import('katex').then(
    (m) => {
      katex = m.default
      for (const show of waiting) show()
    },
    () => {
      // Offline or replaced by a newer build: the formulas stay readable as LaTeX, and the next one tries again.
      loading = undefined
    },
  )
  return loading
}

function subscribe(show: () => void) {
  waiting.add(show)
  loadKatex()
  return () => waiting.delete(show)
}

/** Render LaTeX with KaTeX. Invalid input is shown in red instead of throwing. */
export function Tex({
  latex,
  display = false,
  className = '',
}: { latex: string; display?: boolean; className?: string }) {
  const engine = useSyncExternalStore(subscribe, () => katex)
  const html = useMemo(
    () =>
      engine?.renderToString(latex || '\\square', {
        displayMode: display,
        throwOnError: false,
        output: 'html',
        strict: 'ignore',
      }),
    [engine, latex, display],
  )
  if (html === undefined)
    return (
      <span className={`font-mono text-[0.85em] text-muted ${display ? 'block' : ''} ${className}`}>
        {latex}
      </span>
    )
  // biome-ignore lint/security/noDangerouslySetInnerHtml: KaTeX output is sanitized markup generated from the formula
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
