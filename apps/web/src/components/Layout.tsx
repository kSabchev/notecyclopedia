import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setLanguage } from '../i18n'
import { api } from '../lib/api'
import { signOut, useSession } from '../lib/auth'
import { forgetLesson, readLesson } from '../lib/offlineLesson'
import { keys } from '../lib/queryKeys'
import { WEB_PACKS } from '../packs'
import { ConnectionBanner } from './ConnectionBanner'
import { FeedbackProvider } from './FeedbackProvider'
import {
  BookIcon,
  CalcIcon,
  CalendarIcon,
  CloseIcon,
  HomeIcon,
  LectureIcon,
  LinkIcon,
  MenuIcon,
  PlusIcon,
  QuestionIcon,
  SearchIcon,
  SigmaIcon,
  SparkIcon,
  UploadIcon,
  UserIcon,
} from './Icons'
import { NewCourse } from './NewCourse'
import { ReadingSession } from './OfflineReader'
import { RouteProgress, useReadyScreen } from './RouteStatus'
import { SearchDialog } from './SearchDialog'
import { SymbolPalette } from './SymbolPalette'
import { ThemeToggle } from './ThemeToggle'
import { Spinner } from './feedback'
import { btn } from './ui'

const navCls =
  'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-ink no-underline hover:bg-bg data-[status=active]:bg-accent-soft data-[status=active]:font-semibold data-[status=active]:text-accent'

export function Brand() {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3 px-2">
      <div
        className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-inverse font-serif text-[22px] italic text-inverse-ink"
        aria-hidden="true"
      >
        ∑
      </div>
      <div className="flex flex-col">
        <span className="text-[17px] font-extrabold tracking-[-0.01em]">{t('app.name')}</span>
        <span className="text-xs text-muted">{t('app.tagline')}</span>
      </div>
    </div>
  )
}

/** The last session the server confirmed, kept across remounts while a session check fails. */
let lastSession: ReturnType<typeof useSession>['data'] = null

/** The screen's own area; its own component, so that loading does not draw the navigation again. */
function Main() {
  const ready = useReadyScreen()
  return (
    <main data-ready={ready} className="box-border min-w-0 flex-[999_1_560px]">
      <Outlet />
    </main>
  )
}

export function Layout() {
  const { t, i18n } = useTranslation()
  const { data, isPending, error, refetch } = useSession()
  // A failed session check (offline, server down) is not a sign-out: keep the session we had, and send to sign-in
  // only when the server says there is none.
  if (data || (!isPending && !error)) lastSession = data
  const session = data ?? (error ? lastSession : null)
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [symbolsOpen, setSymbolsOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list, enabled: !!session })
  const adminAccess = useQuery({
    queryKey: keys.admin.access,
    queryFn: api.admin.access,
    enabled: !!session,
  })

  useEffect(() => {
    if (!isPending && !data && !error) {
      forgetLesson()
      navigate({ to: '/login' })
    }
  }, [isPending, data, error, navigate])

  useEffect(() => {
    if (!data) return
    const lesson = readLesson()
    if (!lesson) return
    if (
      lesson.owner !== data.user.id ||
      (courses.isSuccess && !courses.data.some((c) => c.id === lesson.courseId))
    ) {
      forgetLesson(lesson.id)
      return
    }
    const expire = () => {
      readLesson()
    }
    const timer = setTimeout(expire, Math.max(0, lesson.expires - Date.now()) + 10)
    return () => clearTimeout(timer)
  }, [data, courses.isSuccess, courses.data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false)
        setSymbolsOpen(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!session && error)
    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <p className="m-0 text-ink-2">{t('connection.unreachable')}</p>
        <button type="button" className={btn('primary')} onClick={() => refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  if (isPending || !session)
    return (
      <div role="status" className="flex min-h-screen items-center justify-center gap-3 text-muted">
        <Spinner className="text-xl" />
        {t('common.loading')}
      </div>
    )

  const symbolsButton = (
    <button
      type="button"
      aria-expanded={symbolsOpen}
      aria-controls="math-symbol-palette"
      onClick={() => setSymbolsOpen(!symbolsOpen)}
      className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-3 rounded-lg text-ink hover:bg-bg md:w-full md:justify-start md:px-3"
    >
      <SigmaIcon />
      <span className="max-md:sr-only">{t('symbols.open')}</span>
    </button>
  )
  const content = (
    <FeedbackProvider>
      <RouteProgress />
      <ConnectionBanner />
      <div className="flex min-h-screen flex-col md:flex-row">
        <div
          data-print-hide
          className="sticky top-0 z-40 flex items-center justify-between gap-1 border-b border-line bg-surface px-2 py-2.5 md:hidden"
        >
          <button
            type="button"
            aria-label={t(mobileNavOpen ? 'nav.closeMenu' : 'nav.openMenu')}
            aria-expanded={mobileNavOpen}
            aria-controls="main-navigation"
            onClick={() => setMobileNavOpen((open) => !open)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-ink hover:bg-bg"
          >
            {mobileNavOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          <Brand />
          <ThemeToggle />
          {symbolsButton}
        </div>
        {mobileNavOpen && (
          <button
            type="button"
            aria-label={t('nav.closeMenu')}
            onClick={() => setMobileNavOpen(false)}
            className="nc-fade fixed inset-0 z-40 cursor-pointer border-0 bg-black/40 md:hidden"
          />
        )}
        <nav
          id="main-navigation"
          aria-label="Main"
          data-print-hide
          className={`${mobileNavOpen ? 'nc-slide-left flex' : 'hidden'} fixed inset-y-0 left-0 z-50 box-border w-[280px] max-w-[85vw] flex-col gap-6 overflow-y-auto border-r border-line bg-surface px-4 py-6 md:sticky md:top-0 md:flex md:h-screen md:max-w-none md:flex-none`}
        >
          <button
            type="button"
            onClick={() => {
              setSearchOpen(true)
              setMobileNavOpen(false)
            }}
            className="flex h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border border-line bg-bg px-3 text-left text-sm text-muted"
          >
            <SearchIcon />
            <span className="flex-1">{t('nav.search')}</span>
            <kbd className="rounded-[5px] border border-line bg-surface px-1.5 font-mono text-xs">Ctrl K</kbd>
          </button>
          <div className="flex flex-col gap-0.5">
            <Link
              to="/"
              className={navCls}
              activeOptions={{ exact: true }}
              onClick={() => setMobileNavOpen(false)}
            >
              <HomeIcon />
              {t('nav.home')}
            </Link>
            <Link to="/practise" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <QuestionIcon />
              {t('nav.practise')}
            </Link>
            <Link to="/study" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <CalendarIcon />
              {t('nav.study')}
            </Link>
            <Link to="/lectures" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <LectureIcon />
              {t('nav.lectures')}
            </Link>
            <Link to="/wiki" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <BookIcon />
              {t('nav.wiki')}
            </Link>
            <Link to="/formulas" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <SigmaIcon />
              {t('nav.formulas')}
            </Link>
            <Link to="/calculators" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <CalcIcon />
              {t('nav.calculators')}
            </Link>
            {WEB_PACKS.map((pack) => (
              <pack.Nav key={pack.id} className={navCls} onNavigate={() => setMobileNavOpen(false)} />
            ))}
            <Link to="/links" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <LinkIcon />
              {t('nav.links')}
            </Link>
            <div className="hidden md:block">{symbolsButton}</div>
            <Link to="/ai" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <SparkIcon />
              {t('nav.ai')}
            </Link>
            {adminAccess.data?.isAdmin && (
              <Link to="/admin/claude-usage" className={navCls} onClick={() => setMobileNavOpen(false)}>
                {t('nav.admin')}
              </Link>
            )}
            <Link to="/files" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <UploadIcon />
              {t('nav.files')}
            </Link>
            <Link to="/profile" className={navCls} onClick={() => setMobileNavOpen(false)}>
              <UserIcon />
              {t('nav.profile')}
            </Link>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-3">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
                {t('nav.courses')}
              </span>
              <button
                type="button"
                aria-label={t('nav.newCourse')}
                onClick={() => setAdding((a) => !a)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-bg"
              >
                <PlusIcon size={16} />
              </button>
            </div>
            {adding && <NewCourse autoFocus onDone={() => setAdding(false)} />}
            {courses.data?.map((c) => (
              <Link
                key={c.id}
                to="/courses/$courseId"
                params={{ courseId: c.id }}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-ink no-underline hover:bg-bg data-[status=active]:font-semibold"
                onClick={() => setMobileNavOpen(false)}
              >
                <span className="h-2 w-2 rounded-[2px]" style={{ background: c.color }} />
                {c.name}
              </Link>
            ))}
            {courses.data?.length === 0 && !adding && (
              <p className="m-0 px-3 text-sm text-muted">{t('course.none')}</p>
            )}
          </div>
          <div className="mt-auto flex flex-col gap-2 px-2">
            <Link to="/pages/new" className={btn('dark')} onClick={() => setMobileNavOpen(false)}>
              <PlusIcon />
              {t('nav.newPage')}
            </Link>
            <ThemeToggle />
            <div className="flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                className="min-h-11 cursor-pointer text-muted underline"
                onClick={() => setLanguage(i18n.language === 'bg' ? 'en' : 'bg')}
              >
                {t('nav.language')}
              </button>
              <button
                type="button"
                className="min-h-11 cursor-pointer text-muted underline"
                onClick={async () => {
                  forgetLesson()
                  await signOut()
                  lastSession = null
                  navigate({ to: '/login' })
                }}
              >
                {t('nav.signOut')}
              </button>
            </div>
            <span className="truncate text-xs text-muted">
              {session.user.name} · {session.user.email}
            </span>
          </div>
        </nav>
        <Main />
        <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
        <SymbolPalette open={symbolsOpen} onClose={() => setSymbolsOpen(false)} />
      </div>
    </FeedbackProvider>
  )
  return (
    <ReadingSession key={session.session.id} courses={courses.data}>
      {content}
    </ReadingSession>
  )
}
