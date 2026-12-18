import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DocJSON } from '@nc/shared'
import { type PlanPage, planPageLine } from './exam-plan'
import { pageMinutes } from './task-minutes'

const doc = (words: number, formulas: number): DocJSON => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'word '.repeat(words) }] },
    ...Array.from({ length: formulas }, () => ({
      type: 'formula',
      attrs: { latex: 'v = \\sqrt{\\mu / r}' },
    })),
  ],
})

test('a page takes about a minute per 100 words and two per formula, in steps of 5, from 5 to 120', () => {
  assert.equal(pageMinutes(doc(1500, 10)), 35)
  assert.equal(pageMinutes(doc(1000, 0)), 10)
  assert.equal(pageMinutes(doc(20, 0)), 5)
  assert.equal(pageMinutes({ type: 'doc' }), 5)
  assert.equal(pageMinutes(null), 5)
  assert.equal(pageMinutes(doc(50_000, 0)), 120)
})

const page = (extra: Partial<PlanPage>): PlanPage => ({
  id: 'p',
  title: 'Kepler orbits',
  type: 'lecture',
  lectureNumber: 3,
  sections: ['Orbit equation', 'Vis-viva'],
  ...extra,
})

test('a page tells Claude its minutes and what the student’s activity shows', () => {
  assert.equal(
    planPageLine(page({ minutes: 35, confidence: 'shaky', notYet: 2, asked: 1, lastOpenedDays: 20 }), 0),
    'P1: "Kepler orbits" (lecture, lecture 3, about 35 min, student: shaky, 2 quiz questions not known yet, asked the tutor about it 1 time recently, last opened 20 days ago): Orbit equation; Vis-viva',
  )
  assert.equal(planPageLine(page({ lastOpenedDays: null, notYet: 1 }), 4).split(': ')[0], 'P5')
  assert.match(
    planPageLine(page({ lastOpenedDays: null, notYet: 1 }), 4),
    /1 quiz question not known yet, never opened/,
  )
  assert.match(
    planPageLine(page({ pastExams: { problems: 3, exams: 2 } }), 0),
    /\(lecture, lecture 3, its lecture was on 3 past exam problems in 2 exams\)/,
  )
  assert.match(
    planPageLine(page({ pastExams: { problems: 1, exams: 1 } }), 0),
    /on 1 past exam problem in 1 exam\)/,
  )
  // Opened lately, nothing missed or asked: nothing to say about it.
  assert.equal(
    planPageLine(page({ lastOpenedDays: 3, notYet: 0, asked: 0 }), 1),
    'P2: "Kepler orbits" (lecture, lecture 3): Orbit equation; Vis-viva',
  )
})
