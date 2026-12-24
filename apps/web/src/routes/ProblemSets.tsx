import { newSetCode, problemSet } from '@nc/calc'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalculatorTabs } from '../components/calculator/CalculatorTabs'
import { ProblemSheets } from '../components/calculator/ProblemSheets'
import { SkeletonPage, usePageTitle } from '../components/feedback'
import { Button, Empty, ErrorNote, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'

/** A problem set as it is kept in the address, so a link (or a reload) gives the same sheets and key. */
export interface SetsSearch {
  /** The chosen calculators' ids, comma-separated, in order. */
  c?: string
  /** How many numbered variants (one per group). */
  n?: number
  /** 'student': one variant per name in `names`. */
  per?: 'student'
  /** Students' names, one per line. */
  names?: string
  /** The set code: it fixes every number. */
  code?: number
  title?: string
  view?: 'key'
  /** false: the key leaves out the steps. */
  steps?: boolean
}

export const MAX_VARIANTS = 60
const MAX_NAMES = 100
const MAX_CALCULATORS = 20

/**
 * Problem and exam variants from calculators, with an answer key (no AI): choose calculators and how many variants
 * (per group) or whose (per student), then print the sheets and, separately, the key.
 */
export function ProblemSets() {
  const { t } = useTranslation()
  usePageTitle(t('sets.title'))
  const id = useId()
  const search = useSearch({ from: '/app/calculators/sets' })
  const navigate = useNavigate({ from: '/calculators/sets' })
  const update = (patch: Partial<SetsSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true })
  const calculators = useQuery({ queryKey: keys.calculators, queryFn: api.calculators.list })

  // A new set gets its code once; from then on the address keeps it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the address has no code
  useEffect(() => {
    if (search.code === undefined) update({ code: newSetCode() })
  }, [search.code])

  const chosenIds = useMemo(() => (search.c ? search.c.split(',').filter(Boolean) : []), [search.c])
  const available = useMemo(() => (calculators.data ?? []).filter((c) => !c.archivedAt), [calculators.data])
  const chosen = useMemo(
    () => chosenIds.flatMap((cid) => available.filter((c) => c.id === cid)),
    [chosenIds, available],
  )
  const perStudent = search.per === 'student'
  const names = (search.names ?? '')
    .split('\n')
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, MAX_NAMES)
  const count = Math.min(MAX_VARIANTS, Math.max(1, search.n ?? 2))
  const labels = perStudent ? names : Array.from({ length: count }, (_, i) => t('sets.variant', { n: i + 1 }))
  // The labels as one string, so the set is made again only when their text changes.
  const labelText = labels.join('\n')
  const code = search.code ?? 0
  const specs = useMemo(() => chosen.map((c) => c.spec), [chosen])
  const variants = useMemo(
    () =>
      specs.length && labelText ? problemSet(specs, { setCode: code, labels: labelText.split('\n') }) : [],
    [specs, code, labelText],
  )
  const view = search.view === 'key' ? 'key' : 'sheets'

  // Print after the chosen view has rendered.
  const [printing, setPrinting] = useState<'sheets' | 'key' | null>(null)
  useEffect(() => {
    if (printing && printing === view) {
      setPrinting(null)
      window.print()
    }
  }, [printing, view])
  const print = (which: 'sheets' | 'key') => {
    update({ view: which === 'key' ? 'key' : undefined })
    setPrinting(which)
  }

  const toggle = (cid: string, on: boolean) => {
    const next = on ? [...chosenIds.filter((x) => x !== cid), cid] : chosenIds.filter((x) => x !== cid)
    update({ c: next.slice(0, MAX_CALCULATORS).join(',') || undefined })
  }

  if (calculators.isPending) return <SkeletonPage />

  return (
    <div className="flex flex-col gap-7 px-6 pb-18 pt-10 md:px-12 print:p-0">
      <header className="flex flex-col gap-1.5" data-print-hide>
        <h1 className="m-0 text-[40px] font-extrabold leading-[1.05] tracking-[-0.025em]">
          {t('sets.title')}
        </h1>
        <p className="m-0 max-w-3xl text-base text-muted">{t('sets.subtitle')}</p>
      </header>
      <CalculatorTabs current="sets" />
      <ErrorNote error={calculators.error} />

      <section
        aria-label={t('sets.setup')}
        className="flex flex-col gap-5 rounded-[12px] border border-line bg-surface p-5"
        data-print-hide
      >
        <label className="flex max-w-xl flex-col gap-1.5 text-sm font-semibold">
          {t('sets.titleLabel')}
          <input
            className={inputCls}
            value={search.title ?? ''}
            placeholder={t('sets.titlePlaceholder')}
            onChange={(e) => update({ title: e.target.value || undefined })}
          />
        </label>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-sm font-semibold">{t('sets.calculators')}</legend>
          {available.length === 0 ? (
            <Empty>{t('sets.noCalculators')}</Empty>
          ) : (
            <div className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-[10px] border border-line p-2">
              {available.map((c) => (
                <label key={c.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 hover:bg-bg">
                  <input
                    type="checkbox"
                    className="h-[18px] w-[18px] shrink-0 accent-accent"
                    checked={chosenIds.includes(c.id)}
                    onChange={(e) => toggle(c.id, e.target.checked)}
                  />
                  <span className="min-w-0">{c.name}</span>
                </label>
              ))}
            </div>
          )}
          <p className="m-0 text-sm text-muted">{t('sets.calculatorsHint', { max: MAX_CALCULATORS })}</p>
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-1.5 p-0 text-sm font-semibold">{t('sets.variants')}</legend>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-per`}
                checked={!perStudent}
                onChange={() => update({ per: undefined })}
              />
              {t('sets.perGroup')}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-per`}
                checked={perStudent}
                onChange={() => update({ per: 'student' })}
              />
              {t('sets.perStudent')}
            </label>
          </div>
          {perStudent ? (
            <label className="flex max-w-xl flex-col gap-1.5 text-sm font-semibold">
              {t('sets.names')}
              <textarea
                className={`${inputCls} h-auto min-h-32 py-2 font-normal`}
                value={search.names ?? ''}
                placeholder={t('sets.namesPlaceholder')}
                onChange={(e) => update({ names: e.target.value || undefined })}
              />
              <span className="font-normal text-muted">
                {t('sets.namesHint', { count: names.length, max: MAX_NAMES })}
              </span>
            </label>
          ) : (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t('sets.count')}
              <input
                type="number"
                min={1}
                max={MAX_VARIANTS}
                className={`${inputCls} w-28`}
                value={count}
                onChange={(e) => update({ n: Number.parseInt(e.target.value, 10) || 1 })}
              />
            </label>
          )}
        </fieldset>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t('sets.code')}
            <input
              type="number"
              className={`${inputCls} w-36 font-mono`}
              value={code || ''}
              onChange={(e) => {
                const next = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(next) && next >= 0) update({ code: next })
              }}
            />
          </label>
          <Button size="sm" variant="secondary" onClick={() => update({ code: newSetCode() })}>
            {t('sets.newCode')}
          </Button>
          <p className="m-0 basis-full text-sm text-muted">{t('sets.codeHint')}</p>
        </div>
      </section>

      {variants.length === 0 ? (
        <Empty>{chosen.length ? t('sets.noVariants') : t('sets.chooseCalculators')}</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3" data-print-hide>
            <div
              role="radiogroup"
              aria-label={t('sets.show')}
              className="flex gap-1 rounded-[10px] bg-bg p-1"
            >
              {(['sheets', 'key'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => update({ view: v === 'key' ? 'key' : undefined })}
                  className={`min-h-9 cursor-pointer rounded-lg border-0 px-3 text-sm font-semibold ${view === v ? 'bg-surface text-ink shadow-sm' : 'bg-transparent text-muted'}`}
                >
                  {v === 'key' ? t('sets.key') : t('sets.sheets')}
                </button>
              ))}
            </div>
            {view === 'key' && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={search.steps !== false}
                  onChange={(e) => update({ steps: e.target.checked ? undefined : false })}
                />
                {t('sets.withSteps')}
              </label>
            )}
            <span className="flex-1" />
            <Button size="sm" variant="primary" onClick={() => print('sheets')}>
              {t('sets.printSheets')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => print('key')}>
              {t('sets.printKey')}
            </Button>
          </div>
          <p className="m-0 text-sm text-muted" data-print-hide>
            {t('sets.summary', { variants: variants.length, problems: specs.length })}
          </p>
          <ProblemSheets
            title={search.title ?? ''}
            setCode={code}
            specs={specs}
            variants={variants}
            view={view}
            steps={search.steps !== false}
          />
        </>
      )}
    </div>
  )
}
