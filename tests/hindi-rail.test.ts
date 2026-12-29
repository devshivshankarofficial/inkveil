import assert from 'node:assert/strict'
import { test } from 'node:test'
import { passengerTable } from '../src/core/passengers.ts'
import { toLine } from '../src/core/text.ts'
test('Hindi rows stop at current status', () => {
  const lines = [
    ['#', 'नाम', 'सीट', 'वर्तमान'],
    ['१.', 'रीमा', 'बी/१२', 'रद्द'],
    ['२.', 'रवि', 'बी/१३', 'रद्द'],
  ].map((row, i) =>
    toLine(
      row.map((text, j) => ({ text, x: [10, 35, 180, 280][j], y: 20 + i * 20, width: 20, height: 12 })),
    ),
  )
  assert.deepEqual(
    passengerTable(lines).cells.map((c) => c.line.text),
    ['रीमा', 'बी/१२', 'रवि', 'बी/१३'],
  )
})
