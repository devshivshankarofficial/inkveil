import type { Page } from './document.ts'
import { rotateBox, type Box, type Mark } from './geometry.ts'

type Evidence = Pick<Page, 'ocr' | 'repair' | 'region' | 'lines' | 'warnings'>
// Keep document values out of the export dialog, including in accessibility labels.
export function reviewPages(
  pages: Evidence[],
  marks: (Pick<Mark, 'page'> & Partial<Mark>)[],
  remaining: Pick<Mark, 'page'>[],
) {
  return pages.flatMap((page, index) => {
    const reasons: string[] = []
    if (!marks.some((m) => m.page === index)) reasons.push('No redactions')
    const boxes = marks.filter(
      (m): m is Box & Pick<Mark, 'page'> & Partial<Mark> =>
        m.page === index &&
        m.x !== undefined &&
        m.y !== undefined &&
        m.width !== undefined &&
        m.height !== undefined,
    )
    const clipped = page.lines.some((line) =>
      line.words.some((word) => {
        const w = rotateBox(word, line.turns ?? 0)
        let cut = false
        for (const b of boxes) {
          const dx = Math.min(w.x + w.width, b.x + b.width) - Math.max(w.x, b.x)
          const dy = Math.min(w.y + w.height, b.y + b.height) - Math.max(w.y, b.y)
          if (dx >= w.width - 0.01 && dy >= w.height - 0.01) return false
          if (b.kind === 'Drawn area' && dx > w.width * 0.1 && dy > w.height * 0.1) cut = true
        }
        return cut
      }),
    )
    if (clipped) reasons.push('Check partially covered words')
    const count = remaining.filter((m) => m.page === index).length
    if (count) reasons.push(count + (count === 1 ? ' suggestion left' : ' suggestions left'))
    if (!page.lines.length) reasons.push(page.ocr ? 'No words recognized' : 'No searchable text')
    if (page.region && !page.ocr) reasons.push('Only selected areas scanned')
    if (page.repair) reasons.push(page.ocr ? 'Check OCR against original' : 'Incomplete PDF text')
    if (page.lines.some((l) => l.words.some((w) => w.confidence !== undefined && w.confidence < 60)))
      reasons.push('Uncertain OCR')
    reasons.push(...page.warnings)
    return reasons.length ? [{ index, reasons }] : []
  })
}
