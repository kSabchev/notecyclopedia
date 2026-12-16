import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatPageRanges, parsePageRanges } from './page-ranges'

test('pages are chosen as ranges, open ranges and single pages, sorted without repeats', () => {
  assert.deepEqual(parsePageRanges('3-5, 9', 10), [3, 4, 5, 9])
  assert.deepEqual(parsePageRanges('8-', 10), [8, 9, 10])
  assert.deepEqual(parsePageRanges('-2; 10', 10), [1, 2, 10])
  assert.deepEqual(parsePageRanges(' 4–6 , 5 , 1 ', 10), [1, 4, 5, 6])
  assert.deepEqual(parsePageRanges('', 3), [1, 2, 3])
  assert.deepEqual(parsePageRanges(' , ', 3), [1, 2, 3])
})

test('a choice that is not pages of the file says what is wrong', () => {
  assert.throws(() => parsePageRanges('5 10', 20), /not a page or a range/)
  assert.throws(() => parsePageRanges('-', 20), /not a page or a range/)
  assert.throws(() => parsePageRanges('abc', 20), /not a page or a range/)
  assert.throws(() => parsePageRanges('15-25', 20), /pages 1 to 20/)
  assert.throws(() => parsePageRanges('0', 20), /pages 1 to 20/)
  assert.throws(() => parsePageRanges('9-3', 20), /backwards/)
})

test('chosen pages read as short ranges', () => {
  assert.equal(formatPageRanges([20, 21, 22, 37, 38, 50]), '20–22, 37–38, 50')
  assert.equal(formatPageRanges([1]), '1')
  assert.equal(formatPageRanges(parsePageRanges('20-35, 37-42', 60)), '20–35, 37–42')
})
