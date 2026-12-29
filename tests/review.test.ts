import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewPages } from '../src/core/review.ts'
import { toLine } from '../src/core/text.ts'
const word = { text: 'PRIVATE', x: 0, y: 0, width: 10, height: 8 }
const page = { lines: [toLine([word])], warnings: [], repair: false, ocr: false }
test('scan coverage and reader failures stay visible even when suggestions run out', () => {
  const risks = reviewPages(
    [
      page,
      { ...page, region: true, repair: true },
      { ...page, lines: [], ocr: true, warnings: ['Code scanning failed.'] },
      { ...page, ocr: true, lines: [toLine([{ ...word, confidence: 35 }])] },
    ],
    [{ page: 0 }, { page: 1 }, { page: 3 }],
    [],
  )
  assert.deepEqual(risks, [
    { index: 1, reasons: ['Only selected areas scanned', 'Incomplete PDF text'] },
    { index: 2, reasons: ['No redactions', 'No words recognized', 'Code scanning failed.'] },
    { index: 3, reasons: ['Uncertain OCR'] },
  ])
})
