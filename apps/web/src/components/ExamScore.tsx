import type { MockExamScore } from '@nc/shared'
import { useTranslation } from 'react-i18next'

/** "Lectures 1, 3" or "Whole course". */
export function useLecturesLabel() {
  const { t } = useTranslation()
  return (lectures: number[] | null) =>
    lectures
      ? t('mockExam.lectures', { count: lectures.length, lectures: lectures.join(', ') })
      : t('mockExam.wholeCourse')
}

export function ExamScore({ score }: { score: MockExamScore }) {
  const { t } = useTranslation()
  return (
    <span className="text-sm text-muted">
      {[
        t('mockExam.score.correct', { count: score.correct }),
        t('mockExam.score.partly', { count: score.partly }),
        t('mockExam.score.incorrect', { count: score.incorrect }),
        ...(score.open ? [t('mockExam.score.open', { count: score.open })] : []),
      ].join(' · ')}
    </span>
  )
}
