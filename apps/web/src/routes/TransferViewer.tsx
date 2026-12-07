import { CENTRAL_BODIES, transferWidgetSchema } from '@nc/shared'
import { Link, useSearch } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../components/feedback'
import { TransferView } from '../components/widgets/transfer/TransferView'

/** Central body and both orbit radii (km, from the body's centre) from the URL, e.g. `/transfer?r1=6678&r2=42164`. */
export interface TransferSearch {
  body?: string
  r1?: number
  r2?: number
}

/** Low Earth orbit at 300 km to geostationary orbit. */
const START = { r1: 6678, r2: 42164 }

/** A standalone Hohmann transfer diagram between two circular orbits. */
export function TransferViewer() {
  const { t } = useTranslation()
  usePageTitle(t('transfer.viewerTitle'))
  const search = useSearch({ from: '/app/transfer' })
  const body = CENTRAL_BODIES.some((b) => b.key === search.body) ? (search.body as string) : 'earth'
  const { r1, r2 } = useMemo(() => {
    const parsed = transferWidgetSchema.safeParse({
      kind: 'transfer',
      body,
      r1: Number.isFinite(search.r1) ? search.r1 : START.r1,
      r2: Number.isFinite(search.r2) ? search.r2 : START.r2,
    })
    return parsed.success ? parsed.data : START
  }, [body, search.r1, search.r2])

  return (
    <div className="flex flex-col gap-6 px-6 pb-18 pt-10 md:px-12">
      <header className="flex max-w-[640px] flex-col gap-2">
        <h1 className="m-0 text-[40px] font-extrabold tracking-[-0.025em]">{t('transfer.viewerTitle')}</h1>
        <p className="m-0 text-[17px] text-muted">{t('transfer.viewerSubtitle')}</p>
        <Link to="/orbit" search={{ body }} className="text-[15px] font-semibold text-accent">
          {t('orbit.viewerTitle')}
        </Link>
      </header>
      <div className="overflow-hidden rounded-[14px] border border-line bg-surface">
        <TransferView key={`${body}:${r1}:${r2}`} body={body} r1={r1} r2={r2} />
      </div>
    </div>
  )
}
