import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detect, toLine } from '../src/core/detect.ts'
import { imageBoxes, visualMarks } from '../src/core/visuals.ts'
import { needsRepair } from '../src/core/quality.ts'
import { includeRepeated } from '../src/core/repeated.ts'

const size = { width: 920, height: 1100 }
function run(text: string, x: number, y: number) {
  return toLine(
    text.split(' ').map((text) => {
      const width = text.length * 6
      const word = { text, width, x, y, height: 12 }
      x += width + 3
      return word
    }),
  )
}
test('form questions are not values when the answer column is far away', () => {
  const lines = [
    run('Full Name (as declared by the Candidate)', 10, 30),
    run('DEVIKA RAO', 588, 30),
    run('Universal Registration Number', 10, 60),
    run('82303456610', 588, 60),
    run('Mobile Number', 10, 90),
    run('9990004433', 588, 90),
    run('Father’s Name : KIRAN RAO', 10, 120),
    run('Mother’s Name : NILA RAI', 380, 120),
    run('Guardian Name : RAJU SEN', 10, 150),
    run('Gender : Female', 380, 150),
  ]
  const fields = detect(lines, 0, size)
  assert.deepEqual(
    fields.map((h) => h.kind),
    [
      'Name',
      'Registration number',
      'Phone number',
      'Family member',
      'Family member',
      'Family member',
      'Gender',
    ],
  )
  assert.ok(fields.slice(0, 3).every((h) => h.x > 580))
  assert.equal(fields[0].value, 'DEVIKA RAO')
  assert.equal(
    detect(
      [run('Full Name as declared by Candidate', 10, 30), run('Is the above name correct?', 10, 58)],
      0,
      size,
    ).length,
    0,
  )
})

test('inline and wrapped written dates are matched only in birth date context', () => {
  const lines = [
    run('Date of Birth: 07/01/2000 In words: (SEVENTH JANUARY', 50, 40),
    run('TWO THOUSAND)', 50, 57),
    run('Amount', 50, 110),
    run('In words: FIVE THOUSAND', 50, 129),
  ]
  assert.deepEqual(
    detect(lines, 0, size).map((h) => h.value),
    ['07/01/2000', '(SEVENTH JANUARY', 'TWO THOUSAND)'],
  )
})
test('adjacent name parts, family details and non-Latin values remain distinct', () => {
  const lines = [
    run('First Name : TARA Middle Name : SRI Last Name : DAS', 14, 30),
    run('पिता का नाम : अमर दास', 14, 55),
  ]
  assert.deepEqual(
    detect(lines, 0, size).map((h) => h.value),
    ['TARA', 'SRI', 'DAS', 'अमर दास'],
  )
})
test('a complete name and code can follow a page break without matching partial words', () => {
  const pages = [
    { ...size, lines: [run('Name: TARA SEN', 12, 18), run('URN: 82303456610', 12, 50)] },
    {
      ...size,
      lines: [run('Hello Tara Sen,', 80, 21), run('Tara Senior', 80, 47), run('82303456610', 80, 77)],
    },
  ]
  const hits = includeRepeated(
    pages,
    pages.map((p, i) => detect(p.lines, i, p)),
  )
  assert.deepEqual(
    hits
      .filter((m) => m.page === 1)
      .map((m) => m.value)
      .sort(),
    ['82303456610', 'Tara Sen,'],
  )
  assert.equal(hits.filter((m) => m.kind === 'Registration number').length, 2)
})
test('Hindi in a valid layer is separate from broken glyphs and scanned content under a footer', () => {
  assert.equal(needsRepair([run('नाम: सरिता कुमारी', 30, 40)], [], size), false)
  assert.ok(needsRepair([run('प्र मा ण प त्र', 30, 40)], [], size))
  assert.ok(needsRepair([run('incomplete\u0000word', 30, 40)], [], size))
  assert.ok(needsRepair([run('Page 1', 12, 995)], [{ ...size, x: 0, y: 0 }], size))
})
test('portrait boxes include rotated corners but never duplicate a QR code or a full-page scan', () => {
  const images = imageBoxes([0.8, 0.14, 0.7, 0.14, 0.8, 0.25, 0, 0, 0, 1, 1, 0], size)
  const p = {
    ...size,
    images,
    dense: [],
    lines: [run('Universal Registration Number', 10, 30)],
    codes: [],
  }
  const [area] = visualMarks(p, 0)
  assert.equal(area.kind, 'Possible photo')
  assert.ok(area.x <= 644 && area.x + area.width >= 736)
  assert.equal(visualMarks({ ...p, codes: [{ ...area, kind: 'QR code' }] }, 0).length, 0)
})
test('Hindi and Latin narrative, footer tokens and verification links survive a broken font map as suggestions', () => {
  const lines = [
    run('प्र मा ण पत्र सं ख् या : DEMO/2025/00043', 33, 70),
    run('प्रमाणित किया जाता है कि कनक (Kanak Das) निवासी नमूना नगर', 24, 130),
    run('माता का नाम लीला दास और पिता का नाम अमर दास', 24, 147),
    run('Reference No: DEMO/2025/00043 To View: https://test.invalid/sample Token No: ABCXYZ', 14, 980),
  ]
  const kinds = detect(lines, 0, size).map((m) => m.kind)
  for (const kind of [
    'Certificate details',
    'Certificate number',
    'Verification link',
    'Verification token',
  ])
    assert.ok(kinds.includes(kind as (typeof kinds)[number]))
})
