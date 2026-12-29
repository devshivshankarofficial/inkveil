import { type Kind, type Mark, type Size } from './geometry.ts'
import { makeHit, type Line, type Word } from './text.ts'

type Rule = [Kind, RegExp, RegExp?]
const person =
  /^(?!as\b|of\b|is\b|in\b|the\b|not\b|does\b|declared\b|yes$|no$|candidate$)[\p{L}\p{M}().'’\-]+(?:\s+[\p{L}\p{M}().'’\-]+){0,8}$/iu
const code = /^(?=[\s\S]*[\d०-९])[A-Z\d०-९][A-Z\d०-९./_ -]{2,42}$/i
const date = /^(?:\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4}|\d{1,2}[- ]?[a-z]{3,9}[- ,]+\d{2,4})/i
const rules: Rule[] = [
  [
    'Registration number',
    /^(?:(?:universal |unique |candidate |exam )?(?:registration|application|enrol(?:l)?ment|admission)\s*(?:id|no\.?|number)|URN\b|पंजीकरण\s*(?:संख्या|क्रमांक))/i,
    code,
  ],
  ['School code', /^(?:school\s+)?u[- ]?dise(?:\+)?\s*(?:no\.?|number|code|id)?/i, code],
  [
    'School',
    /^(?:(?:school|college|institution) name|name of (?:the )?(?:school|college|institution))\b/i,
  ],
  [
    'Roll number',
    /^(?:.{0,100}?\b)?roll\s*(?:no\.?|number)\b(?:\s+(?:as (?:per|on)|of|for)\b.*)?/i,
    code,
  ],
  [
    'Certificate number',
    /^(?:(?:passing|birth|community|caste|income|residence|domicile|class [x0-9]+) )?certificate\s*(?:no\.?|number|id)(?:\s+(?:as (?:per|on)|of|for)\b.*)?/i,
    code,
  ],
  [
    'Issue date',
    /^(?:.{0,80}?certificate\s+)?(?:date of (?:issue|issuance)|issue date|issued on)\b(?:\s*\([^)]*\))?/i,
    date,
  ],
  [
    'Family member',
    /^(?:(?:father|mother|guardian|parent|spouse|husband|wife)(?:\s*['’]?\s*s)?\s*(?:full\s+)?name\b|name of (?:the )?(?:father|mother|guardian|spouse)\b|(?:पिता|माता|अभिभावक|पति)\s*(?:का\s*)?नाम)/i,
    person,
  ],
  [
    'Name',
    /^(?:(?:(?:full|passenger|candidate|applicant|customer|patient|employee|legal|first|middle|last|recipient|cardholder|given)\s*)?name\b(?:\s+of (?:the )?(?:applicant|candidate|passenger))?|surname\b|passenger\s*\d*\s*(?=:)|(?:यात्री का |आवेदक का )?नाम)(?:\s*\(?as (?:declared|provided|entered|given)(?: by (?:the )?(?:candidate|applicant))?\)?|\s*\(?as (?:per|on)\b[^:]*\)?)?/i,
    person,
  ],
  [
    'Date of birth',
    /^(?:d\.?o\.?b\.?\b|date of birth\b|birth date\b|जन्म\s*(?:तिथि|दिनांक))(?:\s*\((?:dd|in numbers)[^)]*\))?/i,
    date,
  ],
  [
    'Gender',
    /^(?:gender\b|sex\b|लिंग)/i,
    /^(?:male|female|other|transgender|non[- ]binary|M|F|X|T|पुरुष|महिला)$/i,
  ],
  [
    'Phone number',
    /^(?:mobile|phone|contact|telephone|tel\b|whatsapp|मोबाइल)(?:\s*(?:no\.?|number|नंबर))?/i,
    /^\+?[\d०-९(][\d०-९ .()-]{6,21}$/,
  ],
  ['Email address', /^(?:e\s*[-–]?\s*)?mail(?:\s*(?:id|address))?\b/i, /@/],
  ['Postal code', /^(?:pin\s*code|postal code|zip code|पिन कोड)/i, /^[\d०-९A-Z -]{4,10}$/i],
  [
    'Address',
    /^(?:(?:street|mailing|home|shipping|billing|correspondence|present|residential|permanent|communication|current|postal)\s+)?(?:address\b|पता)(?:\s+for (?:correspondence|communication))?/i,
  ],
  [
    'ID number',
    /^(?:passport|license|national id|tax id|ssn|social security|student id|aadha?ar|pan\b|आधार)(?:\s*(?:card|no\.?|number|id|कार्ड|संख्या|नंबर)){0,2}/i,
    /^(?=.*[\d०-९])[\w०-९ ./*•●-]{4,44}$/,
  ],
  [
    'Marks',
    /^(?:percentage of marks|marks obtained|cgpa|percentage secured)\b/i,
    /^\d{1,4}(?:\.\d+)?\s*%?$/,
  ],
  [
    'Category',
    /^(?:(?:social|reservation|community|caste)\s+)?(?:category|caste|religion|community)\b|^(?:जाति|वर्ग|धर्म)\s*[:：]/i,
  ],
]
const location = (line: Line) => line.y + line.height / 2
const sameAngle = (a: Line, b: Line) => (a.turns ?? 0) === (b.turns ?? 0)
const labelLike =
  /^(?:booking reference|train no|current status|booking status|identity profile|passenger details|page \d|in words|as (?:per|on)|to view|date of|is the|whether|\d+(?:th|st|nd|rd) (?:board|class))\b/i
const ruleFor = (line: Line) => rules.find(([, re]) => re.test(line.text))
const anotherField =
  /\s+(?=(?:(?:first|last|middle|full|father['’]?s|mother['’]?s|guardian['’]?s)\s+name|date of birth|in words|gender|mobile(?: number)?|e-?mail(?: id)?)\s*[:：])/gi

export function formFields(lines: Line[], page: number, size: Size, headers: Set<Word>) {
  const hits: Mark[] = []
  const labels = new Map(lines.map((l) => [l, ruleFor(l)]))
  function record(line: Line, start: number, length: number, kind: Kind) {
    const mark = makeHit(line, start, length, kind, page, size)
    if (mark) hits.push(mark)
  }
  for (const line of lines) {
    if (line.words.some((w) => headers.has(w))) continue
    const parts = line.text.split(anotherField)
    let offset = 0
    for (const part of parts) {
      const partStart = line.text.indexOf(part, offset)
      offset = partStart + part.length
      const rule = parts.length === 1 ? labels.get(line) : rules.find(([, re]) => re.test(part))
      if (!rule) continue
      const [kind, re, valid] = rule
      const end = part.match(re)![0].length
      const value = part
        .slice(end)
        .replace(/^[\s.:：#–\-|*]+/, '')
        .trimEnd()
      if (value && (!valid || valid.test(value)) && !labelLike.test(value)) {
        record(line, partStart + part.length - value.length, value.length, kind)
        continue
      }
      if (value && !/^(?:as |\(|of |no\b|number\b)/i.test(value)) continue
      // A wide label column can be tens of character heights from the value.
      // In a wrapped label the value may be centered between its two baselines.
      const plausible = (other: Line) =>
        other !== line &&
        sameAngle(line, other) &&
        !labels.get(other) &&
        !labelLike.test(other.text) &&
        !other.text.includes('?') &&
        (!valid || valid.test(other.text))
      const right = lines
        .filter(
          (l) =>
            l.x >= line.x + line.width - 1 &&
            Math.abs(location(l) - location(line)) < line.height * 0.89 &&
            plausible(l),
        )
        .sort((a, b) => a.x - b.x)[0]
      const below = lines
        .filter(
          (l) =>
            sameAngle(line, l) &&
            l.y > line.y + line.height * 0.6 &&
            l.y - line.y < line.height * 3.6 &&
            Math.abs(l.x - line.x) < line.height * 1.6,
        )
        .sort((a, b) => a.y - b.y)[0]
      const match = right ?? (below && plausible(below) ? below : undefined)
      if (match) record(match, 0, match.text.length, kind)
    }
  }
  // Printed forms often preserve the complete birth date in a second row.
  for (const line of lines) {
    const prefix = line.text.match(/(?:^|\s)(?:in words?\b|शब्दों में)\s*[:：-]?\s*/i)
    if (
      !prefix ||
      !lines.some(
        (l) =>
          sameAngle(l, line) &&
          (labels.get(l)?.[0] === 'Date of birth' || /\bdate of birth\b/i.test(l.text)) &&
          Math.abs(l.x - line.x) < line.height * 4 &&
          Math.abs(l.y - line.y) < line.height * 3.2,
      )
    )
      continue
    const start = prefix.index! + prefix[0].length
    let first = line
    let value = line.text.slice(start)
    if (value) {
      record(line, start, value.length, 'Birth date in words')
    } else {
      const right = lines.find(
        (l) =>
          sameAngle(line, l) &&
          l.x >= line.x + line.width &&
          Math.abs(location(l) - location(line)) < line.height * 0.65 &&
          !labels.get(l),
      )
      if (right) {
        first = right
        value = right.text
        record(right, 0, value.length, 'Birth date in words')
      }
    }
    // Continue a parenthesized date only down its own column. Do not
    // interpret amounts spelled out elsewhere on a page as birth dates.
    if (value && !value.includes('(')) continue
    for (let row = 0; row < 3 && !value.includes(')'); row++) {
      const next = lines
        .filter(
          (l) =>
            sameAngle(line, l) &&
            l.y > first.y + first.height * 0.5 &&
            l.y - first.y < first.height * 2.2 &&
            l.x >= line.x - line.height * 1.5 &&
            l.x < Math.max(first.x + first.width, line.x + line.width) + line.height,
        )
        .sort((a, b) => a.y - b.y || a.x - b.x)[0]
      if (!next || labels.get(next) || /[:?]/.test(next.text) || !/[a-z\u0900-\u097f]/i.test(next.text))
        break
      record(next, 0, next.text.length, 'Birth date in words')
      first = next
      value += next.text
    }
  }
  return hits
}
