import { certificateFields } from './certificates.ts'
import { formFields } from './fields.ts'
import { keyOf, type Kind, type Mark, type Size } from './geometry.ts'
import { makeHit, type Line } from './text.ts'
import { passengerTable } from './passengers.ts'
export { groupWords, search, toLine, type Line, type Word } from './text.ts'

const patterns: [Kind, RegExp][] = [
  ['Email address', /[\p{L}\d._%+\-]+@[\p{L}\d.\-]+\.[\p{L}]{2,}/giu],
  ['ID number', /\b(?:0[1-9]|[12]\d|3[0-8]|97|99)[a-z]{5}\d{4}[a-z][1-9a-z]z[a-z0-9]\b/gi],
  ['Social Security number', /\b\d{3}-\d{2}-\d{4}\b/g],
  ['ID number', /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ['Payment card', /\b(?:\d[ -]?){12,18}\d\b/g],
  [
    'Phone number',
    /(?<!\d)(?:\+?\d{1,3}[ .\-]?)?(?:\(\d{2,4}\)|\d{2,4})[ .\-]?\d{3,4}[ .\-]?\d{3,4}(?:\s?(?:x|ext\.?)\s?\d+)?(?!\d)/gi,
  ],
]

const labels: [Kind, RegExp][] = [
  [
    'PNR',
    /(?:\bP[. ]*N[. ]*R\.?(?=\b|\s|:|\d)|पी\s*एन\s*आर|पीएनआर)(?:\s*(?:no\.?|number|code|id|संख्या))?/i,
  ],
  [
    'Transaction ID',
    /(?:\b(?:transaction|txn|trans\.?)\s*(?:id|no\.?|number|ref(?:erence)?)|लेनदेन\s*(?:आईडी|संख्या))/i,
  ],
  ['Ticket number', /(?:\b(?:e[ -]?)?(?:ticket|tkt)\s*(?:no\.?|number|id|#)|टिकट\s*(?:नंबर|संख्या))/i],
  [
    'Booking reference',
    /\b(?:booking|reservation|confirmation) (?:id|no\.?|number|code|ref(?:erence)?)\b/i,
  ],
  [
    'Account number',
    /^(?:bank account|account|routing|iban|policy|member|upi)(?: (?:no\.?|number|id))?\b/i,
  ],
]
const travelKinds = new Set<Kind>(['PNR', 'Transaction ID', 'Ticket number', 'Booking reference'])

function valueForLabel(label: Line, lines: Line[], kind: Kind) {
  const cx = label.x + label.width / 2
  const plausible = (line: Line) =>
    !labels.some(([, pattern]) => pattern.test(line.text)) &&
    (!travelKinds.has(kind) || /[\d०-९]|[A-Z]{5,}/.test(line.text))
  // Some ticket templates center a short PNR label above a much wider number.
  const below = lines
    .filter(
      (l) =>
        l !== label &&
        (l.turns ?? 0) === (label.turns ?? 0) &&
        l.y > label.y + label.height * 0.55 &&
        l.y - label.y < label.height * 3.8 &&
        (Math.abs(l.x - label.x) < label.height * 1.6 ||
          Math.abs(l.x + l.width / 2 - cx) < label.height * 1.7),
    )
    .sort((a, b) => a.y - b.y)[0]
  const right = lines
    .filter(
      (l) =>
        (l.turns ?? 0) === (label.turns ?? 0) &&
        l.x > label.x + label.width &&
        l.x - label.x - label.width < 10 * label.height &&
        Math.abs(l.y + l.height / 2 - label.y - label.height / 2) < label.height * 0.65 &&
        plausible(l),
    )
    .sort((a, b) => a.x - b.x)[0]
  if (right && /[:#]\s*$/.test(label.text)) return right
  return below && plausible(below) ? below : right
}

function plausibleCard(digits: string) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    const n = Number(digits[digits.length - 1 - i]) * (i % 2 === 1 ? 2 : 1)
    sum += n > 9 ? n - 9 : n
  }
  return sum % 10 === 0 && !/^(\d)\1+$/.test(digits)
}

export function detect(lines: Line[], page: number, size: Size): Mark[] {
  const results = new Map<string, Mark>()
  const priority: Mark[] = []
  function add(line: Line, start: number, length: number, kind: Kind, explicit = false) {
    const hit = makeHit(line, start, length, kind, page, size)
    if (!hit || results.has(keyOf(hit))) return
    if (
      !explicit &&
      priority.some(
        (field) =>
          Math.min(field.x + field.width, hit.x + hit.width) - Math.max(field.x, hit.x) >
            0.65 * hit.width &&
          Math.min(field.y + field.height, hit.y + hit.height) - Math.max(field.y, hit.y) >
            0.6 * hit.height,
      )
    )
      return
    results.set(keyOf(hit), hit)
    if (explicit) priority.push(hit)
  }
  const { headers, cells } = passengerTable(lines)
  for (const { line, kind } of cells) add(line, 0, line.text.length, kind, true)
  for (const hit of [
    ...certificateFields(lines, page, size),
    ...formFields(lines, page, size, headers),
  ]) {
    if (results.has(keyOf(hit))) continue
    results.set(keyOf(hit), hit)
    priority.push(hit)
  }
  const rail = lines.some((line) =>
    /\b(?:PNR|IRCTC|railways?|berth|train no|passenger details)\b/i.test(line.text),
  )
  for (const line of lines) {
    if (line.words.some((w) => headers.has(w))) continue
    for (const [kind, re] of labels) {
      const match = line.text.match(re)
      if (!match) continue
      const suffix = line.text.slice(match.index! + match[0].length)
      const value = suffix.replace(/^[\s.:#–\-|]+/, '')
      let target: Line | undefined = line
      let start = line.text.length - value.length
      if (!value) {
        target = valueForLabel(line, lines, kind)
        start = 0
      }
      if (!target) continue
      let length = target.text.length - start
      if (travelKinds.has(kind)) {
        const code = target.text
          .slice(start)
          .match(
            /^(?:[\d०-९]{3}[- ]?[\d०-९]{3}[- ]?[\d०-९]{4}(?![\d०-९])|[\d०-९][\d०-९ -]{7,20}[\d०-९](?![\d०-९])|[A-Z0-9०-९][A-Z0-9०-९/-]{3,29})/i,
          )?.[0]
        if (!code || (!/[\d०-९]/.test(code) && !/^[A-Z]{5,8}$/.test(code))) continue
        length = code.length
      }
      add(target, start, length, kind, true)
    }
  }
  for (const line of lines) {
    const claimed: { start: number; end: number }[] = []
    for (const [kind, re] of patterns) {
      for (const m of line.text.matchAll(re)) {
        const digits = m[0].replace(/\D/g, '')
        if (kind === 'Phone number' && digits.length < 9) continue
        const start = m.index,
          end = start + m[0].length
        if (claimed.some((range) => range.start < end && range.end > start)) continue
        claimed.push({ start, end })
        let title = kind
        if (kind === 'Payment card' && !plausibleCard(digits)) title = 'Reference number'
        if (
          kind === 'Phone number' &&
          (rail || digits.length !== 10) &&
          /^\d+$/.test(m[0]) &&
          !/phone|mobile|contact|tel|मोबाइल/i.test(line.text)
        )
          title = 'Reference number'
        add(line, start, m[0].length, title)
      }
    }
  }
  const secondary = (m: Mark) => Number(['Age', 'Gender', 'Coach / berth'].includes(m.kind))
  return [...results.values()].sort((a, b) => secondary(a) - secondary(b) || a.y - b.y || a.x - b.x)
}
