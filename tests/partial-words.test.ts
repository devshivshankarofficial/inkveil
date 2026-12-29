import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reviewPages } from '../src/core/review.ts'
import { toLine } from '../src/core/text.ts'
test('rotated word clipping ignores touch and a full covering box', () => {
  const p = {
    lines: [{ ...toLine([{ text: 'private', x: 10, y: -60, width: 80, height: 20 }]), turns: 1 }],
    repair: false,
    ocr: false,
    warnings: [],
  }
  const box = { kind: 'Drawn area' as const, page: 0, x: 40, y: 10, width: 20, height: 40 }
  assert.deepEqual(reviewPages([p], [{ ...box, kind: 'Name' }], []), [])
  assert.deepEqual(reviewPages([p], [box], [])[0].reasons, ['Check partially covered words'])
  assert.deepEqual(reviewPages([p], [box, { ...box, height: 80 }], []), [])
  assert.deepEqual(reviewPages([p], [{ ...box, x: 60 }], []), [])
})
