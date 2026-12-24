import { describe, expect, it } from 'vitest'
import { chunkText, docText, extractFormulas, withBlockIds } from './doc'

describe('doc helpers', () => {
  const doc = {
    type: 'doc' as const,
    content: [
      { type: 'heading', content: [{ type: 'text', text: 'Motion' }] },
      { type: 'formula', attrs: { latex: 'v = v_0 + at', label: '4.1', pinned: true } },
      { type: 'paragraph', content: [{ type: 'text', text: 'Ускорение.' }] },
    ],
  }
  it('extracts text and formulas', () => {
    expect(docText(doc)).toContain('$v = v_0 + at$')
    expect(docText(doc)).toContain('Ускорение.')
    expect(extractFormulas(doc)).toEqual([
      { nodeId: null, latex: 'v = v_0 + at', label: '4.1', description: null, pinned: true },
    ])
  })
  it('assigns missing and duplicate formula ids, keeping existing ones', () => {
    const formula = (id?: string) => ({ type: 'formula', attrs: { latex: 'x', ...(id ? { id } : {}) } })
    const input = {
      type: 'doc' as const,
      content: [
        formula('keep'),
        formula('keep'),
        { type: 'blockquote', content: [formula()] },
        { type: 'paragraph', content: [{ type: 'text', text: 'x' }] },
      ],
    }
    let n = 0
    const { doc: out, changed } = withBlockIds(input, () => `new-${++n}`)
    expect(changed).toBe(true)
    expect(extractFormulas(out).map((f) => f.nodeId)).toEqual(['keep', 'new-1', 'new-2'])
    expect(out.content?.[3]).toBe(input.content[3])
    expect(withBlockIds(out)).toEqual({ doc: out, changed: false })
  })
  it('chunks long text', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} `.repeat(20)).join('\n\n')
    const chunks = chunkText(text, 1000, 100)
    expect(chunks.length).toBeGreaterThan(5)
    expect(chunks.every((c) => c.length <= 1100)).toBe(true)
  })
})
