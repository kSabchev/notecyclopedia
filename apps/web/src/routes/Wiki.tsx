import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PlusIcon } from '../components/Icons'
import { GroupingToggle, PageList, useGrouping } from '../components/PageList'
import { SkeletonList, usePageTitle } from '../components/feedback'
import { Empty, ErrorNote, btn } from '../components/ui'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'

export function Wiki() {
  const { t } = useTranslation()
  usePageTitle(t('nav.wiki'))
  const qc = useQueryClient()
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const [editing, setEditing] = useState(false)
  const [grouping, setGrouping] = useGrouping()
  const [draggedCourseId, setDraggedCourseId] = useState<string>()
  const reorder = useMutation({
    mutationFn: (courseIds: string[]) => api.courses.reorder(courseIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.courses }),
  })
  const moveCourse = (from: number, to: number) => {
    const rows = courses.data
    if (!rows || to < 0 || to >= rows.length || from === to) return
    const courseIds = rows.map((course) => course.id)
    const [moved] = courseIds.splice(from, 1)
    courseIds.splice(to, 0, moved!)
    reorder.mutate(courseIds)
  }
  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="m-0 text-[40px] font-extrabold tracking-[-0.025em]">{t('nav.wiki')}</h1>
        <div className="flex flex-wrap gap-2">
          <GroupingToggle grouping={grouping} onChange={setGrouping} />
          <button
            type="button"
            aria-pressed={editing}
            className={btn(editing ? 'dark' : 'secondary')}
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? t('course.doneOrdering') : t('course.editOrdering')}
          </button>
          <Link to="/pages/new" className={btn('primary')}>
            <PlusIcon />
            {t('nav.newPage')}
          </Link>
        </div>
      </header>
      <ErrorNote error={reorder.error ?? courses.error} />
      {courses.isPending && <SkeletonList rows={3} />}
      {courses.data?.length === 0 && <Empty>{t('course.none')}</Empty>}
      {courses.data?.map((c, i) => (
        <section
          key={c.id}
          draggable={editing && !reorder.isPending}
          onDragStart={() => setDraggedCourseId(c.id)}
          onDragOver={(event) => {
            if (editing) event.preventDefault()
          }}
          onDrop={(event) => {
            event.preventDefault()
            const from = courses.data?.findIndex((course) => course.id === draggedCourseId) ?? -1
            moveCourse(from, i)
            setDraggedCourseId(undefined)
          }}
          onDragEnd={() => setDraggedCourseId(undefined)}
          className={`flex flex-col gap-3 ${editing ? 'cursor-move' : ''} ${draggedCourseId === c.id ? 'opacity-50' : ''}`}
          aria-labelledby={`c-${c.id}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`c-${c.id}`} className="m-0 flex items-center gap-2.5 text-xl font-bold">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c.color }} />
              <Link to="/courses/$courseId" params={{ courseId: c.id }} className="text-ink no-underline">
                {c.name}
              </Link>
            </h2>
            {editing && (
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={t('course.moveUp', { name: c.name })}
                  disabled={i === 0 || reorder.isPending}
                  onClick={() => moveCourse(i, i - 1)}
                  className="h-9 w-9 cursor-pointer rounded-lg text-ink hover:bg-line-soft disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={t('course.moveDown', { name: c.name })}
                  disabled={i === (courses.data?.length ?? 0) - 1 || reorder.isPending}
                  onClick={() => moveCourse(i, i + 1)}
                  className="h-9 w-9 cursor-pointer rounded-lg text-ink hover:bg-line-soft disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ↓
                </button>
              </div>
            )}
          </div>
          <PageList courseId={c.id} editing={false} grouping={grouping} />
        </section>
      ))}
    </div>
  )
}
