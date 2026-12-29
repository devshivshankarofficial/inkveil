import { covers, keyOf, type Mark, type Kind, type Size } from './geometry.ts'
import { makeHit, type Line } from './text.ts'

const names = new Set<Kind>(['Name', 'Family member', 'Signed by'])
const identifiers = new Set<Kind>([
  'Registration number',
  'Roll number',
  'Certificate number',
  'ID number',
  'Phone number',
  'Email address',
  'Postal code',
  'PNR',
  'Transaction ID',
  'School code',
  'Ticket number',
  'Account number',
  'Booking reference',
  'Verification token',
])
const normalize = (word: string) =>
  word
    .normalize('NFKC')
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑]/g, '-')
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
type Candidate = { kind: Kind; words: string[] }

// Index complete values only. A first name, a two-digit age or part of an ID
// must never cause every similar word throughout a document to be covered.
export function includeRepeated(pages: (Size & { lines: Line[] })[], byPage: Mark[][]) {
  const index = new Map<string, Candidate[]>()
  for (const hit of byPage.flat()) {
    if (!names.has(hit.kind) && !identifiers.has(hit.kind)) continue
    const words = hit.value.split(/\s+/).map(normalize)
    if (words.some((w) => !w) || words.length > 9 || words.join('').length < 5) continue
    if (names.has(hit.kind) && words.length < 2) continue
    const list = index.get(words[0]) ?? []
    if (!list.some((c) => c.words.join(' ') === words.join(' '))) list.push({ kind: hit.kind, words })
    index.set(words[0], list)
  }
  return byPage.flatMap((items, page) => {
    const result = new Map(items.map((m) => [keyOf(m), m]))
    for (const line of pages[page].lines) {
      const tokens = line.words.map((w) => normalize(w.text))
      for (const [i, token] of tokens.entries()) {
        const candidates = index.get(token)
        if (!candidates) continue
        for (const { kind, words } of candidates) {
          if (!words.every((s, n) => tokens[i + n] === s)) continue
          const start = line.words[i].start
          const hit = makeHit(
            line,
            start,
            line.words[i + words.length - 1].end - start,
            kind,
            page,
            pages[page],
          )
          if (!hit) continue
          const id = keyOf(hit),
            old = result.get(id)
          if (
            old &&
            old.kind !== 'Reference number' &&
            old.kind !== 'Phone number' &&
            old.kind !== 'Payment card'
          )
            continue
          if (old || !items.some((m) => covers(m, hit))) result.set(id, hit)
        }
      }
    }
    return [...result.values()]
  })
}
