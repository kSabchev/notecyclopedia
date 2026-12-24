import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PlusIcon, UsersIcon } from '../components/Icons'
import { GroupingToggle, PageList, useGrouping } from '../components/PageList'
import { NotFoundScreen } from '../components/RouteStatus'
import { SkeletonPage, Spinner, usePageTitle } from '../components/feedback'
import { Card, ErrorNote, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { useLectureExtras } from '../lib/lectures'
import { courseAnchor } from '../lib/links'
import { keys, studyKeys } from '../lib/queryKeys'

/** Quick ways from a course to its lectures, calculators, exam plans and formulas. */
function CourseLinks({ courseId }: { courseId: string }) {
  const { t } = useTranslation()
  const extras = useLectureExtras()
  const plans = useQuery({ queryKey: studyKeys.plans, queryFn: api.study.plans })
  const coursePlans = (plans.data ?? []).filter((p) => p.courseId === courseId)
  const originals = extras.originalsOf(courseId).length
  const calculators = extras.allCalculatorsOf(courseId).length
  const row = 'flex items-baseline justify-between gap-3 text-sm'
  return (
    <Card className="flex flex-col gap-2.5 p-5">
      <h2 className="m-0 text-base font-bold">{t('connect.inCourse')}</h2>
      <Link to="/lectures" hash={courseAnchor(courseId)} className={row}>
        <span className="font-semibold">{t('connect.lectures')}</span>
        <span className="text-xs text-muted">{t('connect.lectureCount', { count: originals })}</span>
      </Link>
      <Link to="/calculators" search={{ course: courseId }} className={row}>
        <span className="font-semibold">{t('connect.calculators')}</span>
        <span className="text-xs text-muted">{t('connect.calculatorCount', { count: calculators })}</span>
      </Link>
      <Link to="/formulas" className={row}>
        <span className="font-semibold">{t('connect.formulas')}</span>
      </Link>
      <div className="flex flex-col gap-1 border-t border-line-soft pt-2.5">
        <span className="text-xs font-semibold text-muted">{t('connect.plans')}</span>
        {coursePlans.length === 0 && (
          <Link to="/study" className="text-sm">
            {t('connect.noPlans')}
          </Link>
        )}
        {coursePlans.map((plan) => (
          <Link key={plan.id} to="/study/$planId" params={{ planId: plan.id }} className="text-sm">
            {plan.title}
          </Link>
        ))}
      </div>
    </Card>
  )
}

function Members({ courseId, isOwner }: { courseId: string; isOwner: boolean }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const members = useQuery({ queryKey: keys.members(courseId), queryFn: () => api.courses.members(courseId) })
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const invite = useMutation({
    mutationFn: () => api.courses.addMember(courseId, { email, role }),
    onSuccess: () => {
      setEmail('')
      qc.invalidateQueries({ queryKey: keys.members(courseId) })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    invite.mutate()
  }
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="m-0 flex items-center gap-2 text-base font-bold">
        <UsersIcon size={18} />
        {t('course.members')}
      </h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {members.data?.map((m) => (
          <li key={m.userId} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">
              <b className="font-semibold">{m.name}</b> <span className="text-muted">{m.email}</span>
            </span>
            <span className="text-muted">{t(`course.role.${m.role}`)}</span>
          </li>
        ))}
      </ul>
      {isOwner && (
        <form onSubmit={submit} className="flex flex-col gap-2 border-t border-line-soft pt-3">
          <label htmlFor="invite" className="text-[13px] font-semibold text-muted">
            {t('auth.email')}
          </label>
          <input
            id="invite"
            type="email"
            required
            className={inputCls}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="flex gap-2">
            <label htmlFor="invite-role" className="sr-only">
              Role
            </label>
            <select
              id="invite-role"
              className={`${inputCls} flex-1`}
              value={role}
              onChange={(e) => setRole(e.target.value as 'editor' | 'viewer')}
            >
              <option value="editor">{t('course.role.editor')}</option>
              <option value="viewer">{t('course.role.viewer')}</option>
            </select>
            <button type="submit" className={btn('dark')} disabled={invite.isPending}>
              {invite.isPending && <Spinner />}
              {t('course.invite')}
            </button>
          </div>
          <p className="m-0 text-xs text-muted">{t('course.inviteHint')}</p>
          <ErrorNote error={invite.error} />
        </form>
      )}
    </Card>
  )
}

/**
 * A course pack to hand to students (owners and editors): the course without personal data, which they import as
 * their own copy with Import a backup. The lecture originals always go; the sources of articles on request.
 */
function CoursePack({ courseId }: { courseId: string }) {
  const { t } = useTranslation()
  const [sources, setSources] = useState(false)
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="m-0 text-base font-bold">{t('course.pack')}</h2>
      <p className="m-0 text-sm text-muted">{t('course.packHint')}</p>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={sources}
          onChange={(e) => setSources(e.target.checked)}
        />
        {t('course.packSources')}
      </label>
      <a
        className={`${btn('secondary', 'sm')} self-start`}
        href={api.backup.packUrl(courseId, sources)}
        download
      >
        {t('course.packDownload')}
      </a>
    </Card>
  )
}

export function CourseView() {
  const { t } = useTranslation()
  const { courseId } = useParams({ from: '/app/courses/$courseId' })
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const [editing, setEditing] = useState(false)
  const [grouping, setGrouping] = useGrouping()
  const course = courses.data?.find((c) => c.id === courseId)
  usePageTitle(course?.name)
  if (courses.isPending) return <SkeletonPage />
  if (courses.error)
    return (
      <div className="p-10">
        <ErrorNote error={courses.error} />
      </div>
    )
  // Not one of your courses (or deleted): say so rather than wait forever.
  if (!course) return <NotFoundScreen />
  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="m-0 flex items-center gap-3 text-[40px] font-extrabold tracking-[-0.025em]">
          <span className="h-4 w-4 rounded" style={{ background: course.color }} />
          {course.name}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/courses/$courseId/overview" params={{ courseId }} className={btn('secondary')}>
            {t('overview.button')}
          </Link>
          {!editing && <GroupingToggle grouping={grouping} onChange={setGrouping} />}
          {course.role !== 'viewer' && (
            <button
              type="button"
              aria-pressed={editing}
              className={btn(editing ? 'dark' : 'secondary')}
              onClick={() => setEditing((value) => !value)}
            >
              {editing ? t('course.doneOrdering') : t('course.editOrdering')}
            </button>
          )}
          {course.role !== 'viewer' && (
            <Link to="/pages/new" search={{ courseId }} className={btn('primary')}>
              <PlusIcon />
              {t('nav.newPage')}
            </Link>
          )}
        </div>
      </header>
      <div className="flex flex-wrap items-start gap-8">
        <div className="min-w-0 flex-[3_1_520px]">
          {/* Reordering works on the sections by type. */}
          <PageList courseId={courseId} editing={editing} grouping={editing ? 'type' : grouping} />
        </div>
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <CourseLinks courseId={courseId} />
          <Members courseId={courseId} isOwner={course.role === 'owner'} />
          {course.role !== 'viewer' && <CoursePack courseId={courseId} />}
        </div>
      </div>
    </div>
  )
}
