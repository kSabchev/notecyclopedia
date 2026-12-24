import assert from 'node:assert/strict'
import { test } from 'node:test'
import { otherLanguage } from './search-words'

test('the other language is the one a question is not in', () => {
  assert.equal(otherLanguage('Why is a planet fastest at periapsis?'), 'Bulgarian')
  assert.equal(otherLanguage('Защо планетата е най-бърза в перицентъра?'), 'English')
  // Terms and symbols stay in Latin letters in a Bulgarian question.
  assert.equal(otherLanguage('Как се извежда vis-viva equation от energy conservation?'), 'English')
  assert.equal(otherLanguage('7345 + 2 = ?'), null)
  assert.equal(otherLanguage(''), null)
})
