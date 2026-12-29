import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detect, toLine } from '../src/core/detect.ts'
const size = { width: 600, height: 600 }
const hits = (text: string) =>
  detect([toLine([{ text, x: 10, y: 10, width: 150, height: 12 }])], 0, size)
test('Hindi labels with bullet masks keep the final digits', () => {
  assert.equal(hits('आधार कार्ड नंबर: •••• •••• १२३४')[0]?.kind, 'ID number')
  assert.equal(hits('Aadhaar: ●●●● ●●●● 1234')[0]?.kind, 'ID number')
  assert.equal(hits('Aadhaar: XXXX XXXX XXXX').length, 0)
})
