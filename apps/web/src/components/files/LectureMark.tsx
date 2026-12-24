import type { FileAsset } from '@nc/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { type CourseOption, useTaken } from '../../lib/lectures'
import { keys } from '../../lib/queryKeys'
import { Spinner } from '../feedback'
import { ErrorNote, btn, inputCls } from '../ui'

/** "Original · Lecture 3" on an upload, and marking or unmarking it as the original of a lecture of a course. */
export function LectureMark({ file, courses }: { file: FileAsset; courses: CourseOption[] }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [courseId, setCourseId] = useState(file.courseId)
  const canEdit = courses.some((c) => c.id === file.courseId)
  const set = useMutation({
    mutationFn: (n: number | null) =>
      api.files.setLecture(file.id, n, n !== null && courseId !== file.courseId ? courseId : undefined),
    onSuccess: () => {
      setEditing(false)
      setValue('')
      qc.invalidateQueries({ queryKey: keys.files.any })
    },
  })
  const n = Number(value)
  const course = courses.find((c) => c.id === courseId)
  const { taken, note } = useTaken(course, value.trim() ? n : null, file.id)
  const valid = Number.isSafeInteger(n) && n > 0 && !taken
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      {file.lectureNumber !== null && (
        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-semibold text-accent">
          {t('files.originalBadge', { n: file.lectureNumber })}
        </span>
      )}
      {canEdit &&
        (file.lectureNumber !== null ? (
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-muted underline"
            disabled={set.isPending}
            onClick={() => set.mutate(null)}
          >
            {set.isPending && <Spinner />}
            {t('files.unmark')}
          </button>
        ) : editing ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (valid) set.mutate(n)
            }}
          >
            <select
              aria-label={t('files.lectureCourse')}
              className={`${inputCls} min-h-8 py-0.5 text-xs`}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              autoFocus
              aria-label={t('files.lectureNo')}
              className={`${inputCls} min-h-8 w-20 py-0.5 text-xs`}
              value={value}
              aria-invalid={taken}
              onChange={(e) => setValue(e.target.value)}
            />
            <button type="submit" className={btn('primary', 'sm')} disabled={!valid || set.isPending}>
              {set.isPending && <Spinner />}
              {t('files.markSave')}
            </button>
            <button type="button" className={btn('ghost', 'sm')} onClick={() => setEditing(false)}>
              {t('files.cancel')}
            </button>
            <p className={`m-0 w-full ${taken ? 'font-semibold text-danger' : 'text-muted'}`}>
              {note}
              {course && courseId !== file.courseId && ` ${t('files.movesTo', { course: course.name })}`}
            </p>
          </form>
        ) : (
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-accent"
            onClick={() => setEditing(true)}
          >
            {t('files.markOriginal')}
          </button>
        ))}
      <ErrorNote error={set.error} />
    </div>
  )
}
