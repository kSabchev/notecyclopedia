import type { WidgetAttrs } from '@nc/shared'
import { Suspense, lazy } from 'react'
import { useTranslation } from 'react-i18next'
import { packBlock } from '../../packs'
import { WidgetFrame } from './WidgetFrame'

/** Calculator and plot blocks need the calculator engine (math.js); it loads only for pages that have them. */
const CalculatorWidgetBlock = lazy(() => import('./CalculatorWidgetBlock'))

type Props = {
  attrs: Record<string, unknown>
  editable: boolean
  onChange: (attrs: WidgetAttrs) => void
  onDelete: () => void
}

/**
 * An embedded calculator or plot, or a subject pack's diagram. Diagrams are drawn without the calculator engine, so
 * pages with only diagrams stay light; calculator and plot blocks load it.
 */
export default function WidgetBlock(props: Props) {
  const { t } = useTranslation()
  const { attrs, editable, onChange, onDelete } = props
  const own = packBlock(attrs.kind)
  if (own)
    return (
      <WidgetFrame title={t(own.title)} editable={editable} onDelete={onDelete}>
        <Suspense fallback={<div className="h-24" />}>
          <own.View attrs={attrs} onSave={editable ? onChange : undefined} />
        </Suspense>
      </WidgetFrame>
    )
  return (
    <Suspense fallback={<div className="h-24 rounded-[12px] border border-line bg-surface" />}>
      <CalculatorWidgetBlock {...props} />
    </Suspense>
  )
}
