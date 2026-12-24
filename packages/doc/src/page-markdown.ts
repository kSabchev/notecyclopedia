import { parsePageLink } from './doc'
import type { DocJSON } from './types'

type Node = {
  type: string
  attrs?: Record<string, unknown>
  text?: string
  content?: Node[]
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

const literal = (text: string) =>
  text
    .replace(/([\\$*_`[\]<>~|&!])/g, '\\$1')
    .replace(/^(\s*)(#{1,6}|[-+])(?=\s)/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])(?=\s)/gm, '$1\\$2')

export function markdownLabel(text: string) {
  return literal(text.replace(/\s+/g, ' ').trim())
}

function code(text: string, block = false, language = '') {
  let size = block ? 3 : 1
  for (const match of text.matchAll(/`+/g)) size = Math.max(size, match[0].length + 1)
  const fence = '`'.repeat(size)
  if (block) return `${fence}${/^[\w#+.-]+$/.test(language) ? language : ''}\n${text}\n${fence}`
  const pad = /^[` ]|[` ]$/.test(text) ? ' ' : ''
  return fence + pad + text + pad + fence
}

/** Export saved reading content only. App links retain the original server's access checks. */
export function pageMarkdown(
  page: { id: string; title: string; content: DocJSON },
  options: {
    origin: string
    imagePath: (id: string) => string | undefined
    /** Generated ZIP paths, relative to this page. */
    localPage?: (id: string) => string | undefined
    note: string
    interactive: string
  },
) {
  const pageUrl = new URL(`/pages/${encodeURIComponent(page.id)}`, options.origin)
  function link(label: string, href: unknown) {
    const target = options.localPage && parsePageLink(href)
    if (target) {
      const local = options.localPage?.(target.pageId)
      if (local) return `[${label}](<${local}${target.nodeId ? `#${target.nodeId}` : ''}>)`
    }
    if (typeof href !== 'string' || !/^(?:https?:\/\/|mailto:|\/(?![\\/])|#)/i.test(href)) return label
    try {
      const url = new URL(href, pageUrl)
      if (url.username || url.password) return label
      return `[${label}](<${url.href}>)`
    } catch {
      return label
    }
  }
  function render(node: Node): string {
    const a = node.attrs ?? {}
    const children = node.content ?? []
    const blocks = () => children.map(render).join('\n\n')
    switch (node.type) {
      case 'text': {
        const marks = node.marks ?? []
        const text = node.text ?? ''
        let value = marks.some((m) => m.type === 'code') ? code(text) : literal(text)
        for (const m of [...marks].reverse()) {
          if (m.type === 'link') value = link(value, m.attrs?.href)
          if (m.type === 'bold') value = `**${value}**`
          if (m.type === 'italic') value = `*${value}*`
          if (m.type === 'strike') value = `~~${value}~~`
          if (m.type === 'underline') value = `<u>${value}</u>`
        }
        return value
      }
      case 'paragraph':
        return children.map(render).join('')
      case 'heading': {
        const anchor =
          options.localPage && typeof a.id === 'string' && /^[\w-]+$/.test(a.id)
            ? `<a id="${a.id}"></a>\n\n`
            : ''
        return `${anchor}${'#'.repeat(Math.min(6, Math.max(1, Number(a.level) || 2)))} ${children.map(render).join('')}`
      }
      case 'hardBreak':
        return '  \n'
      case 'horizontalRule':
        return '---'
      case 'mathInline':
        return `$${String(a.latex ?? '')}$`
      case 'formula': {
        const caption = [a.label ? `(${a.label})` : '', a.description].filter(Boolean).join(' ')
        return `$$\n${String(a.latex ?? '')}\n$$${caption ? `\n\n${literal(caption)}` : ''}`
      }
      case 'codeBlock':
        return code(children.map((c) => c.text).join(''), true, String(a.language ?? ''))
      case 'bulletList':
      case 'orderedList':
        return children
          .map((item, i) => {
            const prefix = node.type === 'orderedList' ? `${(Number(a.start) || 1) + i}. ` : '- '
            return prefix + render(item).replaceAll('\n', `\n${' '.repeat(prefix.length)}`)
          })
          .join('\n')
      case 'callout':
      case 'blockquote':
        return ((node.type === 'callout' ? `**${literal(options.note)}**\n\n` : '') + blocks()).replace(
          /^/gm,
          '> ',
        )
      case 'image': {
        const caption = literal(String(a.caption ?? ''))
        const alt = literal(String(a.alt || a.caption || ''))
        if (typeof a.fileId !== 'string' || !/^[\da-f-]{36}$/i.test(a.fileId)) return caption || alt
        const path = options.imagePath(a.fileId)
        if (!path) return caption || alt
        const image = options.localPage ? `[${alt}](<${path}>)` : link(alt, path)
        return `!${image}${caption ? `\n\n${caption}` : ''}`
      }
      case 'widget': {
        const name = (a.spec as { name?: unknown } | undefined)?.name
        return link(
          literal(options.interactive + (typeof name === 'string' ? ` · ${name}` : '')),
          pageUrl.href,
        )
      }
      default:
        return blocks()
    }
  }
  return `${[`# ${literal(page.title)}`, ...((page.content.content ?? []) as Node[]).map(render)]
    .join('\n\n')
    .trimEnd()}\n`
}
