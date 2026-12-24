import type { WidgetAttrs } from '@nc/shared'
import type { ComponentType } from 'react'

/** A block a subject pack adds to pages, as the web app shows it. Text is given as translation keys. */
export interface PackBlock {
  kind: WidgetAttrs['kind']
  /** The block's title on a page and in an AI answer. */
  title: string
  /** Its name in the insert dialog. */
  option: string
  /** The block as it is first inserted; `Fields` can change it. */
  start: WidgetAttrs
  /** What the insert dialog asks for this block. */
  Fields: ComponentType<{ onChange: (attrs: WidgetAttrs) => void }>
  /** The diagram, loaded when shown. With `onSave`, changes made in it can be saved to the block. */
  View: ComponentType<{ attrs: Record<string, unknown>; onSave?: (attrs: WidgetAttrs) => void }>
  /** The button beside a diagram in an AI answer, to explore it on its own screen. */
  Open: ComponentType<{ attrs: WidgetAttrs }>
}

/** What a subject pack adds to the web app. Its screens are routes in `router.tsx`, loaded on demand like the rest. */
export interface WebPack {
  id: string
  /** The pack's links in the sidebar. */
  Nav: ComponentType<{ className: string; onNavigate: () => void }>
  blocks: PackBlock[]
}
