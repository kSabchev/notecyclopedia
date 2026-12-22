import { expect, it } from 'vitest'
import { bibliography } from './bibliography'

it('escapes TeX, preserves Unicode and distinguishes duplicate filenames without inventing publication data', () => {
  const name = 'Физика_1 & 2 #3%.pdf'
  const { text, bibtex } = bibliography(
    [
      { id: 'aaaaaaaa', name },
      { id: 'bbbbbbbb', name },
    ],
    'A {course}\nLecture $1',
  )
  expect(text).toContain('[2] Физика_1 & 2 #3%.pdf — A {course} Lecture $1')
  expect(bibtex).toContain('Физика\\_1 \\& 2 \\#3\\%.pdf')
  expect(bibtex).toContain('A \\{course\\} Lecture \\$1')
  expect(new Set(bibtex.match(/@misc\{[^,]+/g)).size).toBe(2)
  expect(bibtex).not.toMatch(/author =|year =|url =/)
})
