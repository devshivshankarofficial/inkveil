import { rowsOf, toLine, type Word, type Line } from './text.ts'
import type { Kind } from './geometry.ts'

const center = (word: Word) => word.x + word.width / 2
const middle = (word: Word) => word.y + word.height / 2
const clean = (word: Word) => word.text.replace(/[^\p{L}\p{M}]/gu, '').toLowerCase()

// PDF text runs can be a whole row, a cell or one word. Use the geometry of
// the headers, then walk adjacent data rows until the passenger table ends.
export function passengerTable(lines: Line[]) {
  const headers = new Set<Word>()
  const cells: { line: Line; kind: Kind }[] = []
  for (const turns of new Set(lines.map((l) => l.turns ?? 0))) {
    const rows = rowsOf(lines.filter((l) => (l.turns ?? 0) === turns).flatMap((l) => l.words))
    for (const [rowIndex, row] of rows.entries()) {
      const name = row.find((w) => /^(?:name|names|नाम)$/.test(clean(w)))
      if (!name) continue
      // OCR often drops the slash in "Train No. / Name" and splits the
      // heading across text runs. Its value describes a service, not a person.
      if (
        row.some(
          (w) =>
            w.x < name.x &&
            name.x - w.x < name.height * 10 &&
            /^(?:train|flight|bus|station|ट्रेन)$/.test(clean(w)),
        )
      ) {
        headers.add(name)
        continue
      }
      const age = row.find((w) => w.x > name.x && /^(?:age|आयु|उम्र)$/.test(clean(w)))
      const sex = row.find((w) => w.x > name.x && /^(?:gender|sex|लिंग)$/.test(clean(w)))
      const seatHeader = row.find(
        (w) => w.x > name.x && /^(?:booking|coach|seat|berth|कोच|सीट)$/.test(clean(w)),
      )
      const boundary = age ?? sex ?? seatHeader
      // Short headings can disappear in a scan. Accept a numbered name
      // column on its own only when a nearby passenger heading or # survives.
      const numbered =
        row.some((w) => w.x < name.x && w.text === '#') ||
        [row, rows[rowIndex - 1] ?? []].some((r) =>
          r.some((w) => /^(?:passenger|passengers|यात्री)$/.test(clean(w))),
        )
      if (!boundary && !numbered) continue
      const h = Math.max(name.height, boundary?.height ?? 0)
      const left = row.find((w) => w.x < name.x && /^(?:passenger|यात्री)$/.test(clean(w)))?.x ?? name.x
      const status = row.find(
        (w) => seatHeader && w.x > seatHeader.x && /^(current|वर्तमान)$/.test(clean(w)),
      )
      let y = middle(name)
      let rowNumber = 0
      for (const data of rows.slice(rowIndex + 1)) {
        const nearest = (header: Word | undefined, re: RegExp) =>
          header
            ? data.find(
                (w) =>
                  Math.abs(center(w) - center(header)) < Math.max(header.width * 0.9, h * 1.65) &&
                  re.test(w.text),
              )
            : undefined
        const years = nearest(age, /^[\d०-९]{1,3}(?:y|yrs?)?$/i)
        const gender = nearest(sex, /^(?:M|F|X|T|male|female|other|पुरुष|महिला)$/i)
        const number = data.find((w) => w.x < left + h && /^[\d०-९]{1,3}[.)-]?$/.test(w.text))
        const berth = nearest(seatHeader, /^(?:CNF|RAC|WL|[A-Z]{1,2}[\d०-९]+[/\-])/i)
        const first = years ?? gender ?? number ?? berth
        if (!first || middle(first) - y > h * 3.5) break
        rowNumber++
        const limit = Math.min(
          years?.x ?? Infinity,
          gender?.x ?? Infinity,
          boundary ? boundary.x + h * 0.6 : Infinity,
        )
        let words = data.filter(
          (w) =>
            w.x >= left - h * 1.2 &&
            center(w) < limit &&
            w !== number &&
            w !== years &&
            w !== gender &&
            !/^[|\d०-९#.)-]+$/.test(w.text),
        )
        if (!age && !sex) {
          const gap = words.findIndex(
            (w, i) => i > 0 && w.x - words[i - 1].x - words[i - 1].width > h * 2,
          )
          if (gap > 0) words = words.slice(0, gap)
        }
        function record(words: Word[], kind: Kind) {
          if (words.length) cells.push({ line: { ...toLine(words), turns }, kind })
        }
        headers.add(name)
        if (words.some((w) => /\p{L}/u.test(w.text))) record(words, 'Name')
        else if (age && years && (gender || number || berth) && years.x - left > 3 * h) {
          // A corroborated row with no readable name deserves review. Give it
          // a clearly labeled column box, without inventing a person's name.
          record(
            [
              {
                x: left,
                y: years.y,
                width: years.x - left - h,
                height: years.height,
                text: 'Check row ' + rowNumber + ' manually',
              },
            ],
            'Passenger name area',
          )
        } else break
        if (years) record([years], 'Age')
        if (gender) record([gender], 'Gender')
        if (seatHeader) {
          const seat = data.filter(
            (w) =>
              w.x >= seatHeader.x - h * 1.7 &&
              center(w) < (status?.x ?? Infinity) &&
              w !== gender &&
              w !== years,
          )
          if (seat.some((w) => /[\d०-९]/.test(w.text))) record(seat, 'Coach / berth')
        }
        y = middle(first)
      }
    }
  }
  return { headers, cells }
}
