import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DocJSON } from '@nc/shared'
import { type QuizSection, pickSections, quizSections } from './lecture-quiz'

const heading = (id: string, text: string, level = 2) => ({
  type: 'heading',
  attrs: { id, level },
  content: [{ type: 'text', text }],
})
const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const doc = (...content: unknown[]): DocJSON => ({ type: 'doc', content })

test("a lecture's sections: each page split at its top heading level, empty ones left out", () => {
  const sections = quizSections([
    {
      id: 'p1',
      title: 'Kepler orbits',
      content: doc(
        heading('h1', 'First law'),
        para('Orbits are ellipses.'),
        heading('h1a', 'Foci', 3),
        para('The Sun is at a focus.'),
        heading('h2', 'Second law'),
        para('Equal areas in equal times.'),
        heading('h3', 'Empty'),
      ),
    },
    { id: 'p2', title: 'Transfers', content: doc(para('Two burns.')) },
    { id: 'p3', title: 'Blank', content: doc() },
  ])
  assert.deepEqual(
    sections.map((s) => [s.pageId, s.nodeId, s.label]),
    [
      ['p1', 'h1', 'First law'],
      ['p1', 'h2', 'Second law'],
      ['p2', null, 'Transfers'],
    ],
  )
  // A section keeps its subsections.
  assert.match(sections[0]?.text ?? '', /ellipses[\s\S]*Sun is at a focus/)
  assert.doesNotMatch(sections[0]?.text ?? '', /Equal areas/)
})

test('new questions go to the sections asked about least, at random among equals, in lecture order', () => {
  const section = (nodeId: string): QuizSection => ({
    pageId: 'p',
    pageTitle: 'Page',
    nodeId,
    label: nodeId,
    text: nodeId,
  })
  const sections = ['a', 'b', 'c', 'd', 'e'].map(section)
  const asked = [
    { pageId: 'p', nodeId: 'a' },
    { pageId: 'p', nodeId: 'a' },
    { pageId: 'p', nodeId: 'c' },
    { pageId: 'p', nodeId: 'e' },
  ]
  // b and d were never asked about; one of c and e (asked once) is drawn, here e; a (twice) is left out.
  const draws = { a: 0.1, b: 0.5, c: 0.9, d: 0.2, e: 0.3 } as Record<string, number>
  let i = 0
  const order = ['a', 'b', 'c', 'd', 'e']
  const random = () => draws[order[i++] as string] as number
  assert.deepEqual(
    pickSections(sections, asked, random).map((s) => s.nodeId),
    ['b', 'd', 'e'],
  )
  assert.equal(pickSections(sections.slice(0, 2), asked).length, 2, 'Fewer sections than a quiz uses')
})
