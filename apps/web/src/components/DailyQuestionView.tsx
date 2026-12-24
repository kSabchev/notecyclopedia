import type { DailyExpansionKind, DailyQuestion, QuizRating } from '@nc/shared'
import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { formatCost } from '../lib/format'
import { invalidateQuiz, keys, studyKeys } from '../lib/queryKeys'
import { Markdown } from './Markdown'
import { Spinner } from './feedback'
import { ErrorNote, btn, inputCls } from './ui'

/**
 * A daily question with its answer hidden until asked for. Every extra (a story, a harder question, checking
 * your answer, your own question) happens only on request; answering is never required.
 */
export function DailyQuestionView({ question: q }: { question: DailyQuestion }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [showAnswer, setShowAnswer] = useState(false)
  const [checking, setChecking] = useState(false)
  const [mine, setMine] = useState('')
  const update = (next: DailyQuestion) => {
    qc.setQueryData(
      studyKeys.daily.today,
      (old: { day: string; question: DailyQuestion | null } | undefined) =>
        old?.question?.id === next.id ? { ...old, question: next } : old,
    )
    qc.setQueriesData(
      { queryKey: studyKeys.daily.lists },
      (old: InfiniteData<DailyQuestion[]> | undefined) =>
        old
          ? { ...old, pages: old.pages.map((page) => page.map((x) => (x.id === next.id ? next : x))) }
          : old,
    )
  }
  const expand = useMutation({
    mutationFn: (kind: DailyExpansionKind) => api.daily.expand(q.id, kind),
    onSuccess: update,
  })
  const save = useMutation({
    mutationFn: () =>
      api.daily.save(q.id, {
        question: t('daily.question'),
        answer: t('daily.answer'),
        story: t('daily.story'),
        advanced: t('daily.advanced'),
      }),
    onSuccess: () => q.pageId && qc.invalidateQueries({ queryKey: keys.page(q.pageId) }),
  })
  // Daily questions sit in the question bank too, so they take the same Got it / Not yet as quiz questions.
  const rate = useMutation({
    mutationFn: (rating: QuizRating | null) => api.lectures.rateQuestion(q.questionId as string, rating),
    onMutate: (rating) => update({ ...q, rating }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: studyKeys.daily.any })
      invalidateQuiz(qc)
    },
  })
  const rateButton = (rating: QuizRating, label: string) => (
    <button
      type="button"
      className={btn(q.rating === rating ? 'primary' : 'secondary', 'sm')}
      aria-pressed={q.rating === rating}
      onClick={() => rate.mutate(q.rating === rating ? null : rating)}
    >
      {label}
    </button>
  )
  const cost = q.usage?.costUsd

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {q.pageId ? (
          <Link
            to="/pages/$pageId"
            params={{ pageId: q.pageId }}
            hash={q.nodeId ?? undefined}
            className="font-semibold"
          >
            {q.topic}
          </Link>
        ) : (
          <span className="font-semibold">{q.topic}</span>
        )}
        {q.topic !== q.pageTitle && <span>· {q.pageTitle}</span>}
      </div>
      <div className="text-[17px]">
        <Markdown text={q.question} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn('secondary', 'sm')} onClick={() => setShowAnswer((s) => !s)}>
          {showAnswer ? t('daily.hideAnswer') : t('daily.showAnswer')}
        </button>
        <button type="button" className={btn('secondary', 'sm')} onClick={() => setChecking((s) => !s)}>
          {t('daily.checkMine')}
        </button>
      </div>

      {checking && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!mine.trim()) return
            // The AI portal's "Check my working" mode, with the question's page as the source.
            navigate({
              to: '/ai',
              search: {
                mode: 'check',
                q: `${t('daily.question')}: ${q.question}\n\n${t('daily.myAnswer')}: ${mine.trim()}`,
                pageId: q.pageId ?? undefined,
              },
            })
          }}
        >
          <label htmlFor={`mine-${q.id}`} className="text-[13px] font-semibold text-muted">
            {t('daily.myAnswer')}
          </label>
          <textarea
            id={`mine-${q.id}`}
            rows={3}
            className={inputCls}
            value={mine}
            onChange={(e) => setMine(e.target.value)}
          />
          <button type="submit" className={`${btn('ai', 'sm')} self-start`} disabled={!mine.trim()}>
            {t('daily.check')}
          </button>
        </form>
      )}

      {showAnswer && (
        <section
          aria-label={t('daily.answer')}
          className="flex flex-col gap-2 rounded-[12px] bg-surface-2 px-4 py-3"
        >
          <Markdown text={q.answer} />
          {q.beyondNotes && (
            <p className="m-0 text-sm text-muted">
              <strong>{t('daily.beyondNotes')}</strong> {q.beyondNotes}
            </p>
          )}
          {q.questionId && (
            <div className="flex gap-2">
              {rateButton('got', t('lectures.gotIt'))}
              {rateButton('missed', t('lectures.notYet'))}
            </div>
          )}
        </section>
      )}

      {q.expansions.story && (
        <section aria-label={t('daily.story')} className="flex flex-col gap-1 border-l-4 border-ai pl-4">
          <h3 className="m-0 text-sm font-bold">{t('daily.story')}</h3>
          <Markdown text={q.expansions.story} />
        </section>
      )}
      {q.expansions.advanced && (
        <section
          aria-label={t('daily.advanced')}
          className="flex flex-col gap-1 border-l-4 border-accent pl-4"
        >
          <h3 className="m-0 text-sm font-bold">{t('daily.advanced')}</h3>
          <Markdown text={q.expansions.advanced.question} />
          <details>
            <summary className="cursor-pointer text-sm font-semibold">{t('daily.showAnswer')}</summary>
            <Markdown text={q.expansions.advanced.answer} />
          </details>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
          {t('daily.expand')}
        </span>
        {!q.expansions.story && (
          <button
            type="button"
            className={btn('secondary', 'sm')}
            disabled={expand.isPending}
            onClick={() => expand.mutate('story')}
          >
            {expand.isPending && expand.variables === 'story' && <Spinner />}
            {t('daily.tellStory')}
          </button>
        )}
        {!q.expansions.advanced && (
          <button
            type="button"
            className={btn('secondary', 'sm')}
            disabled={expand.isPending}
            onClick={() => expand.mutate('advanced')}
          >
            {expand.isPending && expand.variables === 'advanced' && <Spinner />}
            {t('daily.harder')}
          </button>
        )}
        <Link
          to="/ai"
          search={{ mode: 'tutor', prefill: t('daily.ownPrefill', { question: q.question }) }}
          className={btn('secondary', 'sm')}
        >
          {t('daily.ownQuestion')}
        </Link>
        <span className="flex-1" />
        {q.pageId &&
          (save.isSuccess ? (
            <Link to="/pages/$pageId" params={{ pageId: q.pageId }} className="text-sm font-semibold">
              {t('daily.savedToPage')} →
            </Link>
          ) : (
            <button
              type="button"
              className={btn('secondary', 'sm')}
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending && <Spinner />}
              {t('daily.saveToPage')}
            </button>
          ))}
      </div>
      {cost != null && (
        <p className="m-0 text-xs text-muted">{t('daily.cost', { cost: formatCost(cost) })}</p>
      )}
      <ErrorNote error={expand.error ?? save.error} />
    </div>
  )
}
