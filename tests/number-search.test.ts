import assert from 'node:assert/strict'
import { test } from 'node:test'
import { search, toLine } from '../src/core/text.ts'
test('formatted numbers work in either script without changing printed values', () => {
  const find = (text: string, q: string) =>
    search([toLine([{ text, x: 30, y: 20, width: 100, height: 12 }])], q, 0, { width: 300, height: 200 })
  assert.equal(find('१२३४५६७८९०', '123-456-7890')[0].value, '१२३४५६७८९०')
  assert.equal(find('123 456 7890', '१२३४५६७८९०').length, 1)
  assert.equal(find('123 456 7890', '123-456-7891').length, 0)
})
