import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

const tabCls = (selected: boolean) =>
  `border-b-2 px-3 py-2 text-sm no-underline ${selected ? 'border-ink font-bold text-ink' : 'border-transparent font-semibold text-muted'}`

/** The tabs of the calculator section: the library, the course constants and the problem sets. */
export function CalculatorTabs({ current }: { current: 'calculators' | 'constants' | 'sets' }) {
  const { t } = useTranslation()
  return (
    <div
      role="tablist"
      aria-label={t('constants.tabs')}
      className="flex gap-2 border-b border-line"
      data-print-hide
    >
      <Link
        to="/calculators"
        role="tab"
        aria-selected={current === 'calculators'}
        className={tabCls(current === 'calculators')}
      >
        {t('calc.title')}
      </Link>
      <Link
        to="/calculators/constants"
        role="tab"
        aria-selected={current === 'constants'}
        className={tabCls(current === 'constants')}
      >
        {t('constants.title')}
      </Link>
      <Link
        to="/calculators/sets"
        role="tab"
        aria-selected={current === 'sets'}
        className={tabCls(current === 'sets')}
      >
        {t('sets.title')}
      </Link>
    </div>
  )
}
