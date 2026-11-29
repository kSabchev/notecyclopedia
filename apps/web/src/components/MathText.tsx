import { inlineContent } from '@nc/shared'
import { useMemo } from 'react'
import { Tex } from './Tex'

/**
 * A line of text with inline math written as `$…$` (as the course overview's definitions are), the math rendered.
 * Lighter than Markdown, which is meant for AI answers.
 */
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => inlineContent(text), [text])
  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.type === 'mathInline' ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed text
          <Tex key={i} latex={String(part.attrs.latex)} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed text
          <span key={i}>{part.text}</span>
        ),
      )}
    </span>
  )
}
