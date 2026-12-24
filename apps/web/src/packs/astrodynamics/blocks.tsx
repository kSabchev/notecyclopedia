import { issuesText } from '@nc/format'
import { OrbitView, TransferView } from '@nc/orbit-view'
import { type WidgetAttrs, orbitWidgetSchema, transferWidgetSchema } from '@nc/shared'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorNote } from '../../components/ui'

type Props = { attrs: Record<string, unknown>; onSave?: (attrs: WidgetAttrs) => void }

function Invalid({ error }: { error: Parameters<typeof issuesText>[0] }) {
  const { t } = useTranslation()
  return (
    <div className="p-5">
      <ErrorNote error={t('widget.invalid', { error: issuesText(error) })} />
    </div>
  )
}

/** An orbit diagram; in an editor it is adjusted in place and saved from the diagram. */
export function OrbitBlock({ attrs, onSave }: Props) {
  const parsed = useMemo(() => orbitWidgetSchema.safeParse(attrs), [attrs])
  if (!parsed.success) return <Invalid error={parsed.error} />
  return (
    <OrbitView
      body={parsed.data.body}
      elements={parsed.data.elements}
      view={parsed.data.view ?? undefined}
      onSave={onSave && ((saved) => onSave({ kind: 'orbit', ...saved }))}
    />
  )
}

/** A Hohmann transfer diagram; like an orbit, it is adjusted in place and saved from the diagram. */
export function TransferBlock({ attrs, onSave }: Props) {
  const parsed = useMemo(() => transferWidgetSchema.safeParse(attrs), [attrs])
  if (!parsed.success) return <Invalid error={parsed.error} />
  return (
    <TransferView
      body={parsed.data.body}
      r1={parsed.data.r1}
      r2={parsed.data.r2}
      onSave={onSave && ((saved) => onSave({ kind: 'transfer', ...saved }))}
    />
  )
}
