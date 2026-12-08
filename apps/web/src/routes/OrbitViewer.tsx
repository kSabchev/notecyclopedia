import {
  CENTRAL_BODIES,
  ORBIT_PRESETS,
  type OrbitalElements,
  orbitalElementsSchema,
  parseTle,
} from '@nc/shared'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../components/feedback'
import { Button, inputCls } from '../components/ui'
import { OrbitView } from '../components/widgets/OrbitView'

/**
 * Elements and central body from the URL, e.g. `/orbit?a=26600&e=0.74&i=63.4&argp=270`. An orbit from a TLE also
 * carries the satellite's name and the epoch (ISO, UTC), which starts the ground track.
 */
export interface OrbitSearch {
  body?: string
  name?: string
  epoch?: string
  a?: number
  e?: number
  i?: number
  raan?: number
  argp?: number
  nu?: number
}

const START = (ORBIT_PRESETS.find((p) => p.key === 'molniya') ?? ORBIT_PRESETS[0])
  ?.elements as OrbitalElements

/** A standalone orbit diagram, also opened from GMAT and FreeFlyer files with their spacecraft's elements. */
export function OrbitViewer() {
  const { t } = useTranslation()
  usePageTitle(t('orbit.viewerTitle'))
  const search = useSearch({ from: '/app/orbit' })
  const body = CENTRAL_BODIES.some((b) => b.key === search.body) ? (search.body as string) : 'earth'
  const elements = useMemo(() => {
    const given = Object.fromEntries(Object.entries(search).filter(([, v]) => Number.isFinite(v)))
    const parsed = orbitalElementsSchema.safeParse({ ...START, ...given })
    return parsed.success ? parsed.data : START
  }, [search])
  const epoch = useMemo(() => {
    const date = body === 'earth' && search.epoch ? new Date(search.epoch) : null
    return date && !Number.isNaN(date.getTime()) ? date : undefined
  }, [body, search.epoch])

  return (
    <div className="flex flex-col gap-6 px-6 pb-18 pt-10 md:px-12">
      <header className="flex max-w-[640px] flex-col gap-2">
        <h1 className="m-0 text-[40px] font-extrabold tracking-[-0.025em]">{t('orbit.viewerTitle')}</h1>
        {search.name || epoch ? (
          <Satellite name={search.name} epoch={epoch} />
        ) : (
          <p className="m-0 text-[17px] text-muted">{t('orbit.viewerSubtitle')}</p>
        )}
        <Link to="/transfer" search={{ body }} className="text-[15px] font-semibold text-accent">
          {t('transfer.openViewer')}
        </Link>
      </header>
      <PasteTle />
      <div className="overflow-hidden rounded-[14px] border border-line bg-surface">
        {/* A new orbit from the URL (a TLE, a preview's spacecraft) starts the diagram afresh. */}
        <OrbitView key={JSON.stringify(search)} body={body} elements={elements} start={epoch} allValues />
      </div>
    </div>
  )
}

/** The satellite a TLE came from: its name, the epoch of its elements and how old they are. */
function Satellite({ name, epoch }: { name?: string; epoch?: Date }) {
  const { t } = useTranslation()
  const days = epoch ? Math.floor((Date.now() - epoch.getTime()) / 86_400_000) : null
  return (
    <div className="flex flex-col gap-1">
      {name && <p className="m-0 text-[20px] font-semibold">{name}</p>}
      {epoch && (
        <p className="m-0 text-[15px] text-muted" data-testid="tle-epoch">
          {t('orbit.tle.epoch', { date: epoch.toISOString().slice(0, 19).replace('T', ' ') })}
          {days !== null && days >= 0 && ` · ${t('orbit.tle.age', { count: days })}`}
        </p>
      )}
      <p className="m-0 text-[13px] text-muted">{t('orbit.tle.note')}</p>
    </div>
  )
}

/** Paste a TLE to see that satellite's orbit; the orbit goes into the URL, so it can be shared and reopened. */
function PasteTle() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const show = () => {
    const result = parseTle(text)
    if (!result.ok) return setError(result.error)
    const { tle } = result
    const valid = orbitalElementsSchema.safeParse(tle.elements)
    if (!valid.success)
      return setError('This orbit cannot be shown: only closed orbits (e below 0.99) are drawn.')
    setError(null)
    navigate({
      to: '/orbit',
      search: {
        body: 'earth',
        ...valid.data,
        name: tle.name ?? `NORAD ${tle.catalogNumber}`,
        epoch: tle.epoch.toISOString(),
      },
    })
  }
  return (
    <details className="max-w-[720px] rounded-[12px] border border-line bg-surface px-4 py-3">
      <summary className="cursor-pointer font-semibold">{t('orbit.tle.paste')}</summary>
      <div className="mt-3 flex flex-col gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold text-muted">
          {t('orbit.tle.label')}
        </label>
        <textarea
          id={id}
          rows={3}
          spellCheck={false}
          className={`${inputCls} h-auto py-2 font-mono text-[13px]`}
          aria-describedby={`${id}-hint`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <span id={`${id}-hint`} className="text-[13px] text-muted">
          {t('orbit.tle.hint')}
        </span>
        {error && (
          <p role="alert" className="m-0 rounded-[10px] bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
        <div>
          <Button variant="primary" size="sm" disabled={!text.trim()} onClick={show}>
            {t('orbit.tle.show')}
          </Button>
        </div>
      </div>
    </details>
  )
}
