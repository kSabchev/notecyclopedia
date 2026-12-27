import {
  type Calculator,
  type FileAsset,
  type PageSummary,
  type QuizStats,
  canDraftArticle,
} from '@nc/shared'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from '@tanstack/react-router'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LectureQuiz } from '../components/LectureQuiz'
import { SkeletonList, Spinner, usePageTitle } from '../components/feedback'
import { useArticleDraft } from '../components/files/useArticleDraft'
import { Empty, ErrorNote, FileBadge, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { useDayLabel } from '../lib/format'
import { type CourseOption, useLectureExtras, useTaken } from '../lib/lectures'
import { type PlanTask, courseAnchor, lectureAnchor, usePlanTasks } from '../lib/links'
import { keys, studyKeys } from '../lib/queryKeys'

type Original = FileAsset & { lectureNumber: number }

/**
 * The original lectures: uploads marked as the original of lecture N (their slides or PDF), in order. Each lists
 * its subset: the pages numbered with that lecture (the article made from it, parts, notes), its example problems
 * and the calculators tagged with it.
 */
export function Lectures() {
  const { t } = useTranslation()
  usePageTitle(t('lectures.title'))
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const editable = courses.data?.filter((c) => c.role !== 'viewer') ?? []
  const [editing, setEditing] = useState(false)
  const extras = useLectureExtras()
  const pages = useQueries({
    queries: (courses.data ?? []).map((c) => ({
      queryKey: keys.pages.ofCourse(c.id),
      queryFn: () => api.pages.list(c.id),
    })),
  })
  const groups = (courses.data ?? []).map((course, i) => {
    const coursePages = pages[i]?.data ?? []
    const calculators = extras.calculatorsOf(course.id)
    const originals = extras.originalsOf(course.id) as Original[]
    const numbered = new Set(originals.map((f) => f.lectureNumber))
    const missing = [
      ...new Set(
        [...coursePages, ...calculators]
          .map((p) => p.lectureNumber)
          .filter((n): n is number => n !== null && !numbered.has(n)),
      ),
    ].sort((a, b) => a - b)
    return { course, originals, coursePages, calculators, missing }
  })
  const loaded = courses.data && !extras.isPending && pages.every((p) => !p.isPending)
  const none = loaded && groups.every((g) => !g.originals.length)
  const tasksFor = usePlanTasks()
  // A link to a lecture (#lecture-…) or a course (#lec-…) scrolls to it once the cards are there.
  const target = useLocation().hash
  useEffect(() => {
    if (loaded && target) document.getElementById(target)?.scrollIntoView({ block: 'start' })
  }, [loaded, target])
  const article = useArticleDraft()
  const ai = useQuery({ queryKey: keys.aiStatus, queryFn: api.ai.status })
  const quizStats = useQuery({ queryKey: studyKeys.quizStats, queryFn: api.lectures.quizStats })

  // The draft of an article from an original, to review and save, in place of the lectures.
  if (article.editor) return article.editor

  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      {article.dialog}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[40px] font-extrabold tracking-[-0.025em]">{t('lectures.title')}</h1>
          <p className="m-0 max-w-[640px] text-muted">{t('lectures.intro')}</p>
        </div>
        {editable.length > 0 && !none && (
          <button
            type="button"
            aria-pressed={editing}
            className={btn(editing ? 'dark' : 'secondary')}
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? t('lectures.done') : t('lectures.edit')}
          </button>
        )}
      </header>
      {!loaded && !courses.error && <SkeletonList rows={3} />}
      <ErrorNote error={courses.error} />
      {none && (
        <Empty>
          {t('lectures.none')} <Link to="/files">{t('lectures.toUploads')}</Link>
        </Empty>
      )}
      {groups
        .filter((g) => g.originals.length || g.missing.length)
        .map(({ course, originals, coursePages, calculators, missing }) => (
          <section key={course.id} aria-labelledby={courseAnchor(course.id)} className="flex flex-col gap-3">
            <h2 id={courseAnchor(course.id)} className="m-0 flex items-center gap-2.5 text-xl font-bold">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: course.color }} />
              <Link
                to="/courses/$courseId"
                params={{ courseId: course.id }}
                className="text-ink no-underline"
              >
                {course.name}
              </Link>
              <span className="text-sm font-normal text-muted">{originals.length}</span>
            </h2>
            <ol className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,360px),1fr))] items-start gap-3 p-0">
              {originals.map((original) => (
                <LectureCard
                  key={original.id}
                  original={original}
                  pages={coursePages.filter((p) => p.lectureNumber === original.lectureNumber)}
                  calculators={calculators.filter((c) => c.lectureNumber === original.lectureNumber)}
                  tasks={tasksFor(
                    { courseId: course.id, lectureNumber: original.lectureNumber },
                    (id) => coursePages.find((p) => p.id === id)?.lectureNumber,
                  )}
                  highlighted={target === lectureAnchor(course.id, original.lectureNumber)}
                  moveTo={editing && course.role !== 'viewer' ? editable : undefined}
                  article={course.role !== 'viewer' ? article : undefined}
                  quiz={{
                    ai: !!ai.data?.configured,
                    stats: quizStats.data?.find(
                      (s) => s.courseId === course.id && s.lectureNumber === original.lectureNumber,
                    ),
                  }}
                />
              ))}
            </ol>
            {missing.length > 0 && (
              <p className="m-0 text-sm text-muted">
                {t('lectures.missing', { list: missing.join(', ') })}{' '}
                <Link to="/files">{t('lectures.toUploads')}</Link>
              </p>
            )}
          </section>
        ))}
    </div>
  )
}

/** Move a lecture to another course, or give it another number: its original, and by default all its parts. */
function MoveLecture({
  original,
  courses,
  onDone,
}: { original: Original; courses: CourseOption[]; onDone: () => void }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [to, setTo] = useState(courses.find((c) => c.id !== original.courseId)?.id ?? original.courseId)
  const [value, setValue] = useState(String(original.lectureNumber))
  const [withParts, setWithParts] = useState(true)
  const n = Number(value)
  const course = courses.find((c) => c.id === to)
  const { taken, note } = useTaken(course, value.trim() ? n : null, original.id)
  const same = to === original.courseId && n === original.lectureNumber
  const valid = Number.isSafeInteger(n) && n > 0 && !taken && !same
  const move = useMutation({
    mutationFn: () =>
      api.lectures.move({
        courseId: original.courseId,
        lectureNumber: original.lectureNumber,
        toCourseId: to,
        toLectureNumber: n,
        withParts,
      }),
    onSuccess: () => {
      for (const queryKey of [keys.files.any, keys.pages.any, keys.calculators, keys.anyPage])
        qc.invalidateQueries({ queryKey })
      onDone()
    },
  })
  const id = `move-${original.id}`
  return (
    <form
      className="flex flex-col gap-2 rounded-[10px] border border-line-soft bg-surface-2 p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) move.mutate()
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-course`} className="text-xs font-semibold text-muted">
            {t('lectures.moveCourse')}
          </label>
          <select
            id={`${id}-course`}
            className={`${inputCls} min-h-9 py-1 text-sm`}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-number`} className="text-xs font-semibold text-muted">
            {t('lectures.moveNumber')}
          </label>
          <input
            id={`${id}-number`}
            type="number"
            min={1}
            inputMode="numeric"
            className={`${inputCls} min-h-9 w-24 py-1 text-sm`}
            value={value}
            aria-invalid={taken}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={withParts} onChange={(e) => setWithParts(e.target.checked)} />
        {t('lectures.withParts')}
      </label>
      <p className={`m-0 text-xs ${taken || same ? 'font-semibold text-danger' : 'text-muted'}`}>
        {same ? t('lectures.sameSpot') : note}
      </p>
      <div className="flex gap-2">
        <button type="submit" className={btn('primary', 'sm')} disabled={!valid || move.isPending}>
          {move.isPending && <Spinner />}
          {t('lectures.moveSave')}
        </button>
        <button type="button" className={btn('ghost', 'sm')} onClick={onDone}>
          {t('lectures.cancel')}
        </button>
      </div>
      <ErrorNote error={move.error} />
    </form>
  )
}

/** Items of a list on a lecture card shown before the rest are folded. */
const SHOWN = 4

function LectureCard({
  original,
  pages,
  calculators,
  tasks,
  highlighted,
  moveTo,
  article,
  quiz,
}: {
  original: Original
  pages: PageSummary[]
  calculators: Calculator[]
  /** Exam prep tasks about this lecture. */
  tasks: PlanTask[]
  /** The card a link jumped to. */
  highlighted: boolean
  /** In edit mode: the courses it can move to. */
  moveTo?: CourseOption[]
  /** Making a wiki article from the original, for editors of the course. */
  article?: ReturnType<typeof useArticleDraft>
  /**
   * "Quiz me on this lecture", once the lecture has pages: with AI set up, or with saved questions to practise.
   */
  quiz?: { ai: boolean; stats?: QuizStats }
}) {
  const { t } = useTranslation()
  const shortDay = useDayLabel('short')
  const [moving, setMoving] = useState(false)
  // The articles made from the original show with it, not again among the pages.
  const articles = original.articles ?? []
  const parts = pages.filter((p) => p.type !== 'seminar' && !articles.some((a) => a.id === p.id))
  const canDraft =
    article &&
    !articles.length &&
    original.status === 'indexed' &&
    !original.noText &&
    canDraftArticle(original.name)
  const problems = pages.filter((p) => p.type === 'seminar')
  const showQuiz = !!quiz && pages.length > 0 && (quiz.ai || !!quiz.stats?.saved)
  /** A list folded after {@link SHOWN} items, the rest behind "N more". */
  const folded = <T,>(items: T[], item: (x: T) => ReactNode) => (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.slice(0, SHOWN).map(item)}
      {items.length > SHOWN && (
        <li>
          <details>
            <summary className="cursor-pointer text-xs font-semibold text-muted">
              {t('connect.more', { count: items.length - SHOWN })}
            </summary>
            <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">{items.slice(SHOWN).map(item)}</ul>
          </details>
        </li>
      )}
    </ul>
  )
  const heading = (text: string) => (
    <h3 className="m-0 text-xs font-semibold uppercase tracking-[0.06em] text-muted">{text}</h3>
  )
  const list = (items: PageSummary[]) =>
    folded(items, (p) => (
      <li key={p.id}>
        <Link to="/pages/$pageId" params={{ pageId: p.id }} className="text-sm">
          {p.title}
        </Link>
      </li>
    ))
  return (
    <li
      id={lectureAnchor(original.courseId, original.lectureNumber)}
      aria-label={t('page.lectureNumber', { n: original.lectureNumber })}
      className={`flex scroll-mt-6 flex-col gap-3 rounded-[12px] bg-surface p-4 ${highlighted ? 'border-2 border-accent' : 'border border-line'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
          {t('page.lectureNumber', { n: original.lectureNumber })}
        </span>
        {moveTo && !moving && (
          <button type="button" className={btn('secondary', 'sm')} onClick={() => setMoving(true)}>
            {t('lectures.move')}
          </button>
        )}
      </div>
      {moveTo && moving && (
        <MoveLecture original={original} courses={moveTo} onDone={() => setMoving(false)} />
      )}
      <a
        href={api.files.url(original.id, true)}
        target="_blank"
        rel="noreferrer"
        aria-label={`${t('lectures.openOriginal')}: ${original.name}`}
        className="flex items-center gap-3 font-semibold text-ink no-underline hover:text-accent"
      >
        <FileBadge name={original.name} />
        <span className="min-w-0 flex-1 truncate">{original.name}</span>
        <span aria-hidden>↗</span>
      </a>
      {articles.map((a) => (
        <Link key={a.id} to="/pages/$pageId" params={{ pageId: a.id }} className="text-sm font-semibold">
          {t('files.articleBadge', { title: a.title })}
        </Link>
      ))}
      {(canDraft || showQuiz) && (
        // The card's actions in one row; a quiz round, once open, takes the full width.
        <div className="flex flex-wrap items-start gap-2">
          {canDraft && (
            <button
              type="button"
              className={btn('secondary', 'sm')}
              disabled={article.busy}
              title={t('lectures.createArticleHint')}
              onClick={() => article.start(original)}
            >
              {article.drafting === original.id ? (
                <span role="status" className="inline-flex items-center gap-2">
                  <Spinner />
                  {article.status}
                </span>
              ) : (
                t('lectures.createArticle')
              )}
            </button>
          )}
          {showQuiz && quiz && (
            <LectureQuiz
              courseId={original.courseId}
              lectureNumber={original.lectureNumber}
              ai={quiz.ai}
              stats={quiz.stats}
              compact
            />
          )}
        </div>
      )}
      {canDraft && article.failed === original.id && <ErrorNote error={article.error} />}
      {(parts.length > 0 || !articles.length) && (
        <div className="flex flex-col gap-1">
          {heading(t('lectures.parts'))}
          {parts.length ? list(parts) : <p className="m-0 text-sm text-muted">{t('lectures.noParts')}</p>}
        </div>
      )}
      {problems.length > 0 && (
        <div className="flex flex-col gap-1">
          {heading(t('lectures.problems'))}
          {list(problems)}
        </div>
      )}
      {calculators.length > 0 && (
        <div className="flex flex-col gap-1">
          {heading(t('lectures.calculators'))}
          {folded(calculators, (c) => (
            <li key={c.id}>
              <Link to="/calculators/$calcId" params={{ calcId: c.id }} className="text-sm">
                {c.name}
              </Link>
            </li>
          ))}
        </div>
      )}
      {tasks.length > 0 && (
        <div className="flex flex-col gap-1">
          {heading(t('connect.tasks'))}
          {folded(tasks, (task) => (
            <li key={`${task.planId}-${task.item.id}`} className="text-sm">
              <Link
                to="/study/$planId"
                params={{ planId: task.planId }}
                className={task.item.done ? 'text-muted line-through' : ''}
              >
                {task.item.focus}
              </Link>{' '}
              <span className="text-xs text-muted">· {shortDay(task.date)}</span>
            </li>
          ))}
        </div>
      )}
    </li>
  )
}
