import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'
import { SkeletonList } from './feedback'
import { Empty, ErrorNote, SectionHeader, inputCls } from './ui'

const PERIODS = [7, 30, 90] as const

/** For admins: how often each screen and feature was used, by everyone together. */
export function FeatureUsage() {
  const { t, i18n } = useTranslation()
  const [days, setDays] = useState<number>(30)
  const usage = useQuery({
    queryKey: keys.admin.featureUsage(days),
    queryFn: () => api.admin.featureUsage(days),
  })
  const number = new Intl.NumberFormat(i18n.language)
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' })
  const features = usage.data?.features ?? []
  const groups = [
    { key: 'actions', rows: features.filter((f) => !f.feature.startsWith('/')) },
    { key: 'screens', rows: features.filter((f) => f.feature.startsWith('/')) },
  ].filter((g) => g.rows.length)

  return (
    <section aria-labelledby="h-feature-usage" className="flex flex-col gap-4">
      <SectionHeader
        id="h-feature-usage"
        title={t('featureUsage.title')}
        action={
          <label className="flex items-center gap-2 font-normal">
            {t('featureUsage.period')}
            <select className={inputCls} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {PERIODS.map((n) => (
                <option key={n} value={n}>
                  {t('featureUsage.days', { count: n })}
                </option>
              ))}
            </select>
          </label>
        }
      />
      <p className="m-0 max-w-[720px] text-sm text-muted">{t('featureUsage.intro')}</p>
      {usage.data?.counting === false && <p className="m-0 text-sm">{t('featureUsage.off')}</p>}
      <ErrorNote error={usage.error} />
      {usage.isPending && <SkeletonList rows={3} />}
      {usage.data && !groups.length && <Empty>{t('featureUsage.empty')}</Empty>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
        {groups.map((group) => (
          <table
            key={group.key}
            className="w-full self-start border-separate border-spacing-0 overflow-hidden rounded-[12px] border border-line bg-surface text-sm"
          >
            <caption className="pb-2 text-left font-semibold">{t(`featureUsage.${group.key}`)}</caption>
            <thead className="bg-surface-2 text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-semibold">{t('featureUsage.feature')}</th>
                <th className="px-2 py-2 text-right font-semibold">{t('featureUsage.times')}</th>
                <th className="px-4 py-2 text-right font-semibold">{t('featureUsage.last')}</th>
              </tr>
            </thead>
            <tbody>
              {group.rows.map((f) => (
                <tr key={f.feature}>
                  <td className="border-t border-line-soft px-4 py-2 [overflow-wrap:anywhere]">
                    {group.key === 'actions' ? (
                      t(`featureUsage.names.${f.feature}`, f.feature)
                    ) : (
                      <code className="text-xs">{f.feature}</code>
                    )}
                  </td>
                  <td className="border-t border-line-soft px-2 py-2 text-right font-mono">
                    {number.format(f.count)}
                  </td>
                  <td className="whitespace-nowrap border-t border-line-soft px-4 py-2 text-right text-muted">
                    {date.format(new Date(`${f.lastDay}T00:00:00Z`))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  )
}
