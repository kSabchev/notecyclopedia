import { ORBIT_PRESETS } from '@nc/orbit'
import type { WidgetAttrs } from '@nc/shared'
import { Link } from '@tanstack/react-router'
import { type ReactNode, lazy, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { OrbitIcon } from '../../components/Icons'
import { Field, btn, inputCls } from '../../components/ui'
import type { WebPack } from '../pack'

/** The diagrams load only when one is shown. */
const OrbitBlock = lazy(() => import('./blocks').then((m) => ({ default: m.OrbitBlock })))
const TransferBlock = lazy(() => import('./blocks').then((m) => ({ default: m.TransferBlock })))

function Nav({ className, onNavigate }: { className: string; onNavigate: () => void }) {
  const { t } = useTranslation()
  return (
    <Link to="/orbit" className={className} onClick={onNavigate}>
      <OrbitIcon />
      {t('nav.orbit')}
    </Link>
  )
}

function OpenOrbit({ attrs }: { attrs: WidgetAttrs }): ReactNode {
  const { t } = useTranslation()
  if (attrs.kind !== 'orbit') return null
  return (
    <Link to="/orbit" search={{ body: attrs.body, ...attrs.elements }} className={btn('secondary', 'sm')}>
      {t('files.openInViewer')}
    </Link>
  )
}

function OpenTransfer({ attrs }: { attrs: WidgetAttrs }): ReactNode {
  const { t } = useTranslation()
  if (attrs.kind !== 'transfer') return null
  const { body, r1, r2 } = attrs
  return (
    <Link to="/transfer" search={{ body, r1, r2 }} className={btn('secondary', 'sm')}>
      {t('transfer.openViewer')}
    </Link>
  )
}

const orbitFrom = (key: string): WidgetAttrs => {
  const preset = ORBIT_PRESETS.find((p) => p.key === key) ?? (ORBIT_PRESETS[0] as (typeof ORBIT_PRESETS)[0])
  return { kind: 'orbit', body: 'earth', elements: preset.elements }
}

/** A new orbit starts from a known one. */
function OrbitFields({ onChange }: { onChange: (attrs: WidgetAttrs) => void }) {
  const { t } = useTranslation()
  const [preset, setPreset] = useState(ORBIT_PRESETS[0]?.key ?? '')
  return (
    <Field label={t('orbit.preset')} htmlFor="widget-preset">
      <select
        id="widget-preset"
        className={inputCls}
        value={preset}
        onChange={(e) => {
          setPreset(e.target.value)
          onChange(orbitFrom(e.target.value))
        }}
      >
        {ORBIT_PRESETS.map((p) => (
          <option key={p.key} value={p.key}>
            {p.name}
          </option>
        ))}
      </select>
    </Field>
  )
}

function TransferFields() {
  const { t } = useTranslation()
  return <p className="m-0 text-sm text-muted">{t('widget.transferHint')}</p>
}

/** Astrodynamics in the web app: the orbit and transfer diagrams, in pages, answers and their own screens. */
export const astrodynamicsWeb: WebPack = {
  id: 'astrodynamics',
  Nav,
  blocks: [
    {
      kind: 'orbit',
      title: 'widget.orbit',
      option: 'widget.kindOrbit',
      start: orbitFrom(''),
      Fields: OrbitFields,
      View: OrbitBlock,
      Open: OpenOrbit,
    },
    {
      kind: 'transfer',
      title: 'widget.transfer',
      option: 'widget.kindTransfer',
      // From low Earth orbit (300 km) to geostationary orbit.
      start: { kind: 'transfer', body: 'earth', r1: 6678, r2: 42164 },
      Fields: TransferFields,
      View: TransferBlock,
      Open: OpenTransfer,
    },
  ],
}
