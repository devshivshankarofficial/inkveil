import type { Page } from './document.ts'
import type { Mark } from './geometry.ts'

type Evidence = Pick<Page, 'ocr' | 'repair' | 'region' | 'lines' | 'warnings'>
// Keep document values out of the export dialog, including in accessibility labels.
export function reviewPages(
  pages: Evidence[],
  marks: Pick<Mark, 'page'>[],
  remaining: Pick<Mark, 'page'>[],
) {
  return pages.flatMap((page, index) => {
    const reasons: string[] = []
    if (!marks.some((m) => m.page === index)) reasons.push('No redactions')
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
