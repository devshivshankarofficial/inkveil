import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { between, bounds, covers, type Mark } from '../src/core/geometry.ts'
import { blackout, checkPixels, compress, imagePdf } from '../src/core/raster.ts'
import { detect, groupWords, search, toLine } from '../src/core/detect.ts'
import { editHistory, initialHistory } from '../src/core/history.ts'

const size = { width: 580, height: 400 }
function line(text: string, x = 10, y = 10) {
  return toLine(
    text.split(' ').map((word) => {
      const width = word.length * 7
      const box = { x, y, width, height: 14, text: word }
      x += width + 4
      return box
    }),
  )
}
const mark: Mark = { page: 0, x: 7, y: 3, width: 7, height: 5, kind: 'Drawn area', value: '' }

test('outward rounding and cropping keep both far edges', () => {
  assert.deepEqual(bounds(between({ x: 10.4, y: 8.5 }, { x: 3.87, y: 4.81 }), size), {
    x: 3,
    y: 4,
    width: 8,
    height: 5,
  })
  assert.deepEqual(bounds({ x: -1, y: 399, width: 590, height: 2 }, size, 3), {
    x: 0,
    y: 396,
    width: 580,
    height: 4,
  })
})
test('coverage requires the full suggestion on the same page', () => {
  assert.ok(covers(mark, mark))
  assert.ok(!covers({ ...mark, page: 1 }, mark))
  assert.ok(!covers({ ...mark, width: 6 }, mark))
})
test('grouping separates columns, joins uneven baselines and associates labels with values', () => {
  const lines = groupWords([
    ...line('Booking reference', 320).words,
    ...line('Passenger name').words,
    ...line('Tess', 10, 36).words,
    ...line('Cole', 44, 37).words,
    ...line('H39K47', 320, 36).words,
  ])
  assert.equal(lines.length, 4)
  assert.deepEqual(
    detect(lines, 2, size)
      .map((m) => [m.kind, m.value, m.page])
      .sort(),
    [
      ['Booking reference', 'H39K47', 2],
      ['Name', 'Tess Cole', 2],
    ],
  )
})
test('inline labels and common patterns find the data, without treating dates as phones', () => {
  const lines = [
    'Name: Tes Lee',
    'Contact me at test+tag@example.org',
    '+1 (202) 555-0100',
    '123-45-6789',
    '4111 1111 1111 1111',
    '2026-08-26',
  ].map((s, i) => line(s, 4, 35 * i))
  const hits = detect(lines, 0, size)
  assert.deepEqual(
    hits.map((h) => h.kind),
    ['Name', 'Email address', 'Phone number', 'Social Security number', 'Payment card'],
  )
  assert.equal(hits[0].value, 'Tes Lee')
  assert.equal(hits[1].value, 'test+tag@example.org')
})
test('literal searches cover whole tokens, preserve phrases and de-duplicate boxes', () => {
  const lines = [line('a.a.a [id] b.x Joe Lake'), line('another [id]', 10, 50)]
  assert.deepEqual(
    search(lines, 'A.', 0, size).map((m) => m.value),
    ['a.a.a'],
  )
  assert.equal(search(lines, '[id]', 0, size).length, 2)
  assert.equal(search(lines, 'joe   LAKE', 0, size)[0].value, 'Joe Lake')
  assert.deepEqual(search(lines, ' ', 0, size), [])
})
test('batch history can undo, redo, branch and clear all references', () => {
  const next = editHistory(initialHistory, [mark, { ...mark, page: 1 }])
  const undo = editHistory(next, 'undo')
  assert.deepEqual(undo.present, [])
  assert.deepEqual(editHistory(undo, 'redo').present, next.present)
  assert.deepEqual(editHistory(undo, [mark]).future, [])
  assert.equal(editHistory(next, 'reset'), initialHistory)
})
test('every pixel in overlapping and edge rectangles becomes opaque black and the rest stays unchanged', () => {
  const width = 19,
    height = 11
  const boxes = [mark, { ...mark, x: 12, y: 6 }, { ...mark, x: 0, y: 0 }]
  const raster = { width, height, data: new Uint8ClampedArray(width * height * 4).fill(99) }
  blackout(raster, boxes)
  checkPixels(raster, boxes)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const covered = boxes.some((b) => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)
      assert.deepEqual(
        Array.from(raster.data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)),
        covered ? [0, 0, 0, 255] : [99, 99, 99, 99],
      )
    }
  raster.data[3] = 5
  assert.throws(() => checkPixels(raster, boxes))
  raster.data[3] = 255
  raster.data[raster.data.length - 2] = 1
  assert.throws(() => checkPixels(raster, boxes))
})
test('invalid bounds fail closed', () => {
  for (const x of [-1, 10, NaN, 0.1, Infinity]) {
    assert.throws(() =>
      blackout({ width: 16, height: 10, data: new Uint8ClampedArray(640) }, [{ ...mark, x }]),
    )
  }
  assert.throws(() => imagePdf([]))
})
test('PDF stream contains exactly the edited RGB raster and a valid cross-reference table', async () => {
  const pixels = { width: 2, height: 1, data: new Uint8ClampedArray([77, 88, 99, 255, 15, 20, 44, 255]) }
  blackout(pixels, [{ x: 0, y: 0, width: 1, height: 1 }])
  const pdf = imagePdf([compress(pixels, { width: 22.4, height: 11.2 })])
  const bytes = Buffer.from(await pdf.arrayBuffer())
  const str = bytes.toString('latin1')
  const xref = Number(str.match(/startxref\n(\d+)/)![1])
  assert.equal(str.slice(xref, xref + 4), 'xref')
  const offsets = Array.from(str.matchAll(/(\d{10}) 00000 n/g))
  assert.equal(offsets.length, 5)
  offsets.forEach(([_, offset], i) => assert.ok(str.startsWith(i + 1 + ' 0 obj', Number(offset))))
  const start = str.indexOf('stream\n') + 7
  const rgb = inflateSync(bytes.subarray(start, str.indexOf('\nendstream')))
  assert.deepEqual([...rgb], [0, 0, 0, 15, 20, 44])
  assert.doesNotMatch(str, /\/(?:Font|Annots|Metadata|Info|AcroForm|EmbeddedFiles)/)
})

test('rotated search pads by font height and projects back to the raster', () => {
  const content = { ...line('River Road', 24, -140), turns: 1 }
  const [result] = search([content], 'River', 0, size)
  assert.ok(result.width < 22 && result.height > 35 && result.height < 48)
  assert.ok(result.x <= 126 && result.y <= 24)
  assert.ok(result.x + result.width >= 140 && result.y + result.height >= 59)
})

test('rail slip follows all numbered passengers, centered PNR and transaction context', () => {
  const lines = groupWords([
    ...line('PNR', 108, 8).words,
    ...line('8724321401', 80, 33).words,
    ...line('#', 12, 70).words,
    ...line('Name', 45, 70).words,
    ...line('Age', 211, 70).words,
    ...line('Gender', 270, 70).words,
    ...line('Booking Status', 357, 70).words,
    ...line('1.', 12, 92).words,
    ...line('DEVIKA RAI', 45, 92).words,
    ...line('51', 214, 92).words,
    ...line('F', 290, 92).words,
    ...line('CNF/S3/43', 359, 92).words,
    ...line('2.', 12, 115).words,
    ...line('KUNAL JAIN', 45, 115).words,
    ...line('22', 214, 115).words,
    ...line('M', 290, 115).words,
    ...line('CNF/S3/44', 359, 115).words,
    ...line('3.', 12, 139).words,
    ...line('SARAH KAUR', 45, 139).words,
    ...line('28', 214, 139).words,
    ...line('F', 290, 139).words,
    ...line('Total amount', 45, 167).words,
    ...line('Transaction ID: 100012341234567', 20, 206).words,
  ])
  const hits = detect(lines, 0, size)
  assert.deepEqual(
    hits.filter((h) => h.kind === 'Name').map((h) => h.value),
    ['DEVIKA RAI', 'KUNAL JAIN', 'SARAH KAUR'],
  )
  assert.equal(hits.find((h) => h.kind === 'PNR')?.value, '8724321401')
  assert.equal(hits.find((h) => h.kind === 'Transaction ID')?.value, '100012341234567')
  assert.equal(hits.filter((h) => h.kind === 'Age').length, 3)
  assert.equal(hits.filter((h) => h.kind === 'Coach / berth').length, 2)
  assert.ok(!hits.some((h) => h.kind === 'Phone number' || h.kind === 'Payment card'))
})
test('generic, compact and grouped ticket fields retain their semantic labels', () => {
  const input = [
    'PNR: 765-234-9810',
    'Txn ID:100023456789012',
    'Ticket No: RS89021',
    'Mobile: 9821232345',
    'PNR No. AF7XZ8',
    'पीएनआर: 1234567890',
  ]
  const results = detect(
    input.map((s, i) => line(s, 3, i * 35 + 5)),
    0,
    size,
  )
  assert.deepEqual(
    results.map((h) => h.kind),
    ['PNR', 'Transaction ID', 'Ticket number', 'Phone number', 'PNR', 'PNR'],
  )
})
test('ordinary dialogue stays searchable across lines and does not become a privacy suggestion', () => {
  const lines = [line('DID YOU', 50, 12), line('TAKE MY', 52, 32), line('BAG?', 65, 54)]
  assert.equal(detect(lines, 0, size).length, 0)
  assert.deepEqual(
    search(lines, 'you take my bag', 0, size).map((h) => h.value),
    ['YOU', 'TAKE MY', 'BAG?'],
  )
  assert.equal(search([line('ONE', 8, 12), line('TWO', 300, 40)], 'one two', 0, size).length, 0)
  assert.equal(search([line('PNR 765-234-9810')], '7652349810', 0, size).length, 1)
})

test('a service name split by OCR is not a passenger, and a missing age cell does not end the table', () => {
  const lines = [
    line('Train No.', 60, 1),
    line('Name', 145, 1),
    line('Desert Express', 145, 24),
    line('Name', 40, 56),
    line('Age', 190, 56),
    line('Gender', 240, 56),
    line('MAYA DEVI', 40, 80),
    line('F', 250, 80),
    line('2.', 7, 104),
    line('ARUN KUMAR', 40, 104),
    line('32', 191, 104),
    line('Fare details', 40, 129),
  ]
  const hits = detect(lines, 0, size)
  assert.deepEqual(
    hits.filter((h) => h.kind === 'Name').map((h) => h.value),
    ['MAYA DEVI', 'ARUN KUMAR'],
  )
})

test('one unreadable passenger gets an area to check without suppressing the next row', () => {
  const rows = [
    line('Name', 41, 8),
    line('Age', 222, 8),
    line('Gender', 318, 8),
    line('1.', 9, 30),
    line('47', 224, 30),
    line('M', 331, 30),
    line('2.', 9, 53),
    line('MIRA DAS', 41, 53),
    line('28', 224, 53),
    line('F', 331, 53),
  ]
  const hits = detect(rows, 0, size)
  const area = hits.find((h) => h.kind === 'Passenger name area')
  assert.ok(
    area && area.x <= 41 && area.x + area.width < 224 && area.y <= 30 && area.y + area.height < 53,
  )
  assert.equal(hits.find((h) => h.kind === 'Name')?.value, 'MIRA DAS')
})
test('numbered passenger names still work when the age and gender headings are illegible', () => {
  const rows = [
    line('Passenger Details', 10, 9),
    line('Name', 41, 30),
    line('1.', 9, 53),
    line('TARA JOSHI', 41, 53),
    line('53', 224, 53),
    line('F', 331, 53),
    line('2.', 9, 76),
    line('RAHUL SEN', 41, 76),
    line('21', 224, 76),
    line('M', 331, 76),
    line('Total fare', 41, 100),
  ]
  assert.deepEqual(
    detect(rows, 0, size).map((h) => h.value),
    ['TARA JOSHI', 'RAHUL SEN'],
  )
})
