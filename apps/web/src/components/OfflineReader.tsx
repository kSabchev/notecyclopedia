import type { DocBlock, DocJSON } from '@nc/doc'
import type { Page } from '@nc/shared'
import { type ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useConnection } from '../lib/connection'
import { DocView } from './DocView'
import { Button } from './ui'

type Snapshot = Pick<Page, 'id' | 'title' | 'content' | 'courseId'>
type Remember = (id: string, page: Snapshot | null) => void
const Visits = createContext<Remember>(() => {})
export const useRememberPage = () => useContext(Visits)
const Recent = createContext<Snapshot[]>([])

/** Mounted for a single confirmed session. Never write documents to browser storage. */
export function ReadingSession({
  children,
  courses,
}: { children: ReactNode; courses: { id: string }[] | undefined }) {
  const [recent, setRecent] = useState<Snapshot[]>([])
  const connection = useConnection()
  const last = useRef(connection)
  useEffect(() => {
    if (connection === 'online' && last.current !== 'online') setRecent([])
    last.current = connection
  }, [connection])
  const remember = useCallback<Remember>((id, page) => {
    setRecent((old) => {
      const rest = old.filter((item) => item.id !== id)
      return page ? [page, ...rest].slice(0, 5) : rest
    })
  }, [])
  const permitted = recent.filter((item) => courses?.some((course) => course.id === item.courseId))
  useEffect(() => {
    if (courses)
      setRecent((old) => old.filter((item) => courses.some((course) => course.id === item.courseId)))
  }, [courses])
  return (
    <Visits.Provider value={remember}>
      <Recent.Provider value={permitted}>{children}</Recent.Provider>
    </Visits.Provider>
  )
}

// Never mount live widgets, fetch images or navigate away from an offline passage.
function readingCopy(doc: DocJSON, placeholder: string): DocJSON {
  const visit = (node: DocBlock & { marks?: { type: string }[] }): DocBlock => {
    if (node.type === 'widget' || node.type === 'image') {
      const caption = node.attrs?.caption || node.attrs?.alt
      return {
        type: 'paragraph',
        content: [{ type: 'text', text: typeof caption === 'string' ? caption : placeholder }],
      }
    }
    const copy = {
      ...node,
      marks: node.marks?.filter((mark) => mark.type !== 'link'),
      content: node.content?.map(visit),
    }
    return copy
  }
  return { type: 'doc', content: (doc.content as DocBlock[] | undefined)?.map(visit) }
}

export function OfflineReader() {
  const recent = useContext(Recent)
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, select] = useState('')
  const page = recent.find((item) => item.id === selected)
  if (!recent.length) return null
  return (
    <>
      <Button
        className="shrink-0"
        size="sm"
        onClick={() => {
          select(recent[0]!.id)
          dialog.current?.showModal()
        }}
      >
        {t('connection.read')}
      </Button>
      <dialog
        ref={dialog}
        onClose={() => select('')}
        aria-labelledby="offline-title"
        className="m-auto max-h-[90dvh] w-[min(760px,calc(100%-24px))] overflow-auto rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2">
          <h2 id="offline-title" className="m-0 text-base font-bold">
            {t('connection.read')}
          </h2>
          <Button size="sm" onClick={() => dialog.current?.close()}>
            {t('common.close')}
          </Button>
        </div>
        <div className="flex flex-col gap-4 p-4 [overflow-wrap:anywhere]">
          <p className="m-0 text-sm text-muted">{t('connection.scope')}</p>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t('connection.recent')}
            <select
              className="min-h-11 w-full rounded-lg border border-line bg-bg px-2"
              value={page?.id ?? recent[0]?.id}
              onChange={(e) => select(e.target.value)}
            >
              {recent.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {selected && <Passage page={page ?? recent[0]!} />}
        </div>
      </dialog>
    </>
  )
}

function Passage({ page }: { page: Snapshot }) {
  const { t } = useTranslation()
  return (
    <article>
      <h1 className="mt-0 font-serif text-3xl">{page.title}</h1>
      <DocView doc={readingCopy(page.content, t('connection.media'))} />
    </article>
  )
}
