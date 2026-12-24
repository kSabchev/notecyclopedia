import { type DocJSON, docText } from '@nc/doc'
import { describeWidget } from './widget'

/** Plain text of a page, with its interactive blocks described (for search, AI context and chunking). */
export const docToText = (doc: DocJSON | null | undefined): string => docText(doc, describeWidget)

/** Plain text of each top-level block (paragraph, heading, list, formula…), for comparing revisions. */
export function docBlocks(doc: DocJSON | null | undefined): string[] {
  return (doc?.content ?? [])
    .map((node) => docToText({ type: 'doc', content: [node] }))
    .filter((text) => text.length > 0)
}
