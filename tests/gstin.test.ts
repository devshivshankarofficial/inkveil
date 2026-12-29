import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detect, toLine } from '../src/core/detect.ts'
const size = { width: 600, height: 600 }
const hits = (text: string) =>
  detect([toLine([{ text, x: 10, y: 10, width: 150, height: 12 }])], 0, size)
test('GSTIN structure and token boundaries', () => {
  assert.equal(hits('27ABCDE1234F1Z5')[0]?.kind, 'ID number')
  assert.equal(hits('27abcde1234f1z5').length, 1)
  for (const s of ['0027ABCDE1234F1Z5', '00ABCDE1234F1Z5', '27ABCDE1234F1Z55'])
    assert.equal(hits(s).length, 0)
})
