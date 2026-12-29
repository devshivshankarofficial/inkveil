import assert from 'node:assert/strict'
import { test } from 'node:test'
import { includeRepeated } from '../src/core/repeated.ts'
import { toLine } from '../src/core/text.ts'
test('printed variants of a full name match across pages', () => {
  const mark = {
    page: 0,
    x: 1,
    y: 1,
    width: 120,
    height: 12,
    value: "Anne-Marie O'Neil",
    kind: 'Name' as const,
  }
  const page = {
    width: 500,
    height: 500,
    lines: ['O’Neil', 'O’Neill'].map((last, i) =>
      toLine(
        ['Anne‑Marie', last].map((text, j) => ({
          text,
          x: 10 + j * 80,
          y: 50 + i * 30,
          width: 65,
          height: 12,
        })),
      ),
    ),
  }
  const copies = includeRepeated([{ ...page, lines: [] }, page], [[mark], []])
  assert.deepEqual(
    copies.slice(1).map((m) => m.value),
    ['Anne‑Marie O’Neil'],
  )
})
