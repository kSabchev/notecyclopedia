import type { DocJSON } from '@nc/doc'
import type { Editor, JSONContent } from '@tiptap/core'

/**
 * A page's document on its way in and out of the editor. TipTap keeps only the attributes a node declares, so an
 * interactive block's own fields (each kind has different ones, and subject packs add more) travel through the editor
 * together in one attribute, `data`. Pages are stored as before, with the fields on the block itself.
 */

const mapWidgets = (
  node: JSONContent,
  change: (attrs: Record<string, unknown>) => Record<string, unknown>,
) => {
  const walk = (n: JSONContent): JSONContent =>
    n.type === 'widget'
      ? { ...n, attrs: change(n.attrs ?? {}) }
      : n.content
        ? { ...n, content: n.content.map(walk) }
        : n
  return walk(node)
}

/** A stored document for `useEditor` or `setContent`. */
export const forEditor = (doc: DocJSON | JSONContent): JSONContent =>
  mapWidgets(doc as JSONContent, (data) => ({ data }))

/** The editor's document as it is stored. */
export const fromEditor = (editor: Pick<Editor, 'getJSON'>): DocJSON =>
  mapWidgets(editor.getJSON(), (attrs) => (attrs.data as Record<string, unknown> | null) ?? {}) as DocJSON
