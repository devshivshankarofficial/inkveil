import {
  bounds,
  enclose,
  rotateBox,
  keyOf,
  covers,
  type Box,
  type Kind,
  type Mark,
  type Size,
} from './geometry.ts'

export type Word = Box & { text: string; confidence?: number }
export type Line = Box & {
  turns?: number
  text: string
  words: (Word & { start: number; end: number })[]
}

// Preserve correspondence between character offsets and whole words. Never crop a word to
// the length of a substring (e.g. a search for the last four digits of an account number).
export function toLine(words: Word[]): Line {
  let text = ''
  const spans = words.map((word) => {
    const start = text.length
    text += word.text + ' '
    return { ...word, start, end: text.length - 1 }
  })
  return { ...enclose(words), text: text.trimEnd(), words: spans }
}

export function rowsOf(words: Word[]) {
  const rows: Word[][] = []
  const center = (word: Word) => word.y + word.height / 2
  for (const word of words.sort((a, b) => center(a) - center(b))) {
    const row = rows.at(-1)
    if (!row || center(word) - center(row[0]) > 0.42 * Math.min(row[0].height, word.height))
      rows.push([word])
    else row.push(word)
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x))
}

export function groupWords(words: Word[]) {
  const rows = rowsOf(words)
  const lines: Line[] = []
  for (const row of rows) {
    let group: Word[] = []
    for (const word of row) {
      const prev = group.at(-1)
      if (prev && word.x - prev.x - prev.width > Math.min(prev.height, word.height) * 1.4) {
        lines.push(toLine(group))
        group = []
      }
      group.push(word)
    }
    if (group.length) lines.push(toLine(group))
  }
  return lines
}

export function makeHit(
  line: Line,
  start: number,
  length: number,
  kind: Kind,
  page: number,
  size: Size,
): Mark | null {
  const words = line.words.filter((w) => w.end > start && w.start < start + length)
  if (!words.length) return null
  const b = enclose(words)
  const dx = b.height * 0.32,
    dy = b.height * 0.15
  const rect = bounds(
    rotateBox(
      { x: b.x - dx, y: b.y - dy, width: b.width + 2 * dx, height: b.height + 2 * dy },
      line.turns ?? 0,
    ),
    size,
  )
  if (!rect.width || !rect.height) return null
  return { ...rect, page, kind, value: words.map((w) => w.text).join(' ') }
}

export type Granularity = 'lines' | 'words'
export function pageText(lines: Line[], page: number, size: Size, mode: Granularity, marks: Mark[]) {
  const areas = new Map<string, Mark>()
  const masks = marks.filter((m) => m.page === page)
  for (const line of lines) {
    let run: Line['words'] = []
    function emit() {
      if (!run.length) return
      const start = run[0].start
      const hit = makeHit(line, start, run[run.length - 1].end - start, 'Page text', page, size)
      if (hit) areas.set(keyOf(hit), hit)
      run = []
    }
    for (const word of line.words) {
      const box = rotateBox(word, line.turns ?? 0)
      if (masks.some((m) => covers(m, { ...m, ...box }))) {
        emit()
        continue
      }
      run.push(word)
      if (mode === 'words') emit()
    }
    emit()
  }
  return [...areas.values()]
}

function adjacent(a: Line, b: Line) {
  const gap = b.y - a.y
  return (
    (a.turns ?? 0) === (b.turns ?? 0) &&
    gap > a.height * 0.35 &&
    gap < Math.max(a.height, b.height) * 3 &&
    Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x)
  )
}

// Match across consecutive lines in one column. Issue a separate rectangle for
// each affected line so a match cannot black out unrelated text in the margins.
export function search(lines: Line[], query: string, page: number, size: Size): Mark[] {
  const latin = (s: string) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
  const numeric = /^[+\d०-९().\s-]+$/.test(query) ? latin(query).replace(/\D/g, '') : ''
  const needle = query.trim().replace(/\s+/g, ' ').toLowerCase()
  if (!needle) return []
  const results = new Map<string, Mark>()
  function add(line: Line, start: number, length: number) {
    const hit = makeHit(line, start, length, 'Search result', page, size)
    if (hit) results.set(keyOf(hit), hit)
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const parts = [{ line, offset: 0 }]
    let text = line.text.toLowerCase()
    if (needle.includes(' ')) {
      for (let j = i + 1; j < lines.length && text.length < line.text.length + needle.length - 1; j++) {
        if (!adjacent(lines[j - 1], lines[j])) break
        parts.push({ line: lines[j], offset: text.length + 1 })
        text += ' ' + lines[j].text.toLowerCase()
      }
    }
    let start = 0
    while ((start = text.indexOf(needle, start)) !== -1 && start < line.text.length) {
      for (const part of parts) {
        const from = Math.max(start, part.offset)
        const to = Math.min(start + needle.length, part.offset + part.line.text.length)
        if (from < to) add(part.line, from - part.offset, to - from)
      }
      start += needle.length
    }
    // A PNR or phone copied without the printed separators should still match.
    if (numeric.length >= 5) {
      for (const candidate of latin(line.text).matchAll(/\d(?:[\s().-]*\d){4,}/g)) {
        const positions = [...candidate[0].matchAll(/\d/g)].map((m) => m.index)
        const digits = candidate[0].replace(/\D/g, '')
        let offset = 0
        while ((offset = digits.indexOf(numeric, offset)) !== -1) {
          add(
            line,
            candidate.index + positions[offset],
            positions[offset + numeric.length - 1] - positions[offset] + 1,
          )
          offset += numeric.length
        }
      }
    }
  }
  return Array.from(results.values())
}
