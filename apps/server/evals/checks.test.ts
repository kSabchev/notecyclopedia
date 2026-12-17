import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cyrillicShare, mathStyleProblems, overlap, within } from './checks'

test('the math style check finds what breaks the style, and passes what follows it', () => {
  assert.deepEqual(mathStyleProblems(['Speed $v = \\sqrt{\\mu/r}$ and $$T = 2\\pi\\sqrt{a^3/\\mu}$$']), [])
  assert.deepEqual(mathStyleProblems(['Escape speed $v_{\\text{esc}}$']), [])
  assert.match(mathStyleProblems(['Inline \\(v\\) here']).join(), /\\\( \\\)/)
  assert.match(mathStyleProblems(['$\\displaystyle \\frac{1}{2}$']).join(), /displaystyle/)
  assert.match(mathStyleProblems(['$v_{esc}$']).join(), /_\{esc\}/)
  assert.match(mathStyleProblems(['$v = 1']).join(), /odd number/)
})

test('language and repeat measures', () => {
  assert.equal(cyrillicShare('Преходът на Хоман'), 1)
  assert.equal(cyrillicShare('Hohmann transfer'), 0)
  assert.ok(
    overlap('Why is the planet fastest at periapsis?', 'Why is the planet fastest at periapsis') > 0.9,
  )
  assert.ok(overlap('Why is the planet fastest at periapsis?', 'What fixes the orbital energy?') < 0.2)
  assert.ok(within(7.546, 7.5461) && !within(7.6, 7.5461))
})
