import { expect, it } from 'vitest'
import { pageMarkdown } from './page-markdown'

const exportDoc = (...content: unknown[]) =>
  pageMarkdown(
    {
      id: 'abc',
      title: 'Физика',
      content: { type: 'doc', content, mistakeNote: { mistake: 'hidden', hint: 'private' } },
    },
    {
      origin: 'https://example.test',
      imagePath: (id) => `/files/${id}`,
      note: 'Note',
      interactive: 'Interactive',
    },
  )
const text = (text: string, marks: unknown[] = []) => ({ type: 'text', text, marks })
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content })

it('preserves LaTeX, separates literal text and excludes editor metadata', () => {
  expect(
    exportDoc(paragraph(text('Price $5. '), { type: 'mathInline', attrs: { latex: 'a_b + \\mu' } }), {
      type: 'formula',
      attrs: { latex: '\\frac{x}{y}' },
    }),
  ).toBe('# Физика\n\nPrice \\$5. $a_b + \\mu$\n\n$$\n\\frac{x}{y}\n$$\n')
})
it('keeps fenced code intact and nested lists indented', () => {
  const result = exportDoc(
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            paragraph(text('First')),
            {
              type: 'orderedList',
              attrs: { start: 3 },
              content: [{ type: 'listItem', content: [paragraph(text('Next'))] }],
            },
          ],
        },
      ],
    },
    { type: 'codeBlock', attrs: { language: 'python' }, content: [text('print("\x60\x60\x60")')] },
  )
  expect(result).toContain('- First\n  \n  3. Next')
  expect(result).toContain('\x60\x60\x60\x60python\nprint("\x60\x60\x60")\n\x60\x60\x60\x60')
})
it('keeps image captions, app references and safe links without allowing raw HTML or script links', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const linked = (href: string) => text('Read', [{ type: 'link', attrs: { href } }])
  const result = exportDoc(
    paragraph(linked('javascript:alert(1)'), linked('/pages/xyz#term'), text('<img>')),
    { type: 'image', attrs: { fileId: id, alt: 'Diagram', caption: 'Figure 1' } },
  )
  expect(result).toContain('Read[Read](<https://example.test/pages/xyz#term>)\\<img\\>')
  expect(result).toContain(`![Diagram](<https://example.test/files/${id}>)\n\nFigure 1`)
  expect(result).not.toContain('javascript:')
})
