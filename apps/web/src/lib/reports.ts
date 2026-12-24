import type { AnyRouter } from '@tanstack/react-router'

/**
 * What the app reports about itself to its own server (no outside service): errors it ran into, and which screens
 * were opened, as route patterns such as `/pages/$pageId`. Notes, answers, searches and addresses are never sent.
 */

const MAX_ERRORS = 5
const sent = new Set<string>()
let currentScreen: string | undefined

function post(url: string, body: unknown) {
  // `keepalive` lets the last report finish while the tab closes. A report that fails is not worth a message.
  fetch(`/api/reports/${url}`, {
    method: 'POST',
    keepalive: true,
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {})
}

/** Quoted text in a message can be from a note: `Unexpected token in "Kepler…"`. */
const withoutQuotes = (text: string) => text.replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”/g, '"…"')

/** Reports an unexpected error, once each and a few per visit. */
export function reportError(error: unknown) {
  if (!(error instanceof Error)) return
  // Not faults of the app: a request that was stopped, a server that cannot be reached, an answer it refused.
  if (error.name === 'AbortError' || error.name === 'ApiError' || !navigator.onLine) return
  const message = withoutQuotes(error.message).slice(0, 300)
  const key = `${error.name}:${message}`
  if (sent.has(key) || sent.size >= MAX_ERRORS) return
  sent.add(key)
  const stack = error.stack
    ?.split('\n')
    .filter((line) => /:\d+:\d+/.test(line))
    .slice(0, 12)
    .join('\n')
  post('errors', { name: error.name, message, stack, screen: currentScreen })
}

const screens: Record<string, number> = {}
function sendScreens() {
  if (!Object.keys(screens).length) return
  post('screens', { screens })
  for (const key of Object.keys(screens)) delete screens[key]
}

/** Starts reporting: errors nothing caught, and screens, counted here and sent together when the tab is hidden. */
export function startReports(router: AnyRouter) {
  window.addEventListener('error', (e) => reportError(e.error))
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason))
  router.subscribe('onResolved', ({ pathChanged }) => {
    const pattern = router.state.matches.at(-1)?.fullPath
    if (typeof pattern !== 'string' || !pattern.startsWith('/') || pattern === '/login') return
    if (!pathChanged && pattern === currentScreen) return
    currentScreen = pattern
    screens[pattern] = (screens[pattern] ?? 0) + 1
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendScreens()
  })
}
