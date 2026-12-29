import { type Line } from './text.ts'
import type { Box, Size } from './geometry.ts'
import { isCertificate } from './certificates.ts'

export function brokenLine(l: Line) {
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uFFFD\uE000-\uF8FF]/.test(l.text)) return true
  const hindi = l.words.filter((w) => /[\u0900-\u097f]/.test(w.text))
  return hindi.length >= 4 && hindi.filter((w) => w.text.length <= 2).length >= hindi.length * 0.5
}

export function needsRepair(lines: Line[], images: Box[], size: Size) {
  // A searchable footer is common on scanned certificates. It gives no
  // information about the image that makes up the rest of the page.
  const mixed = images.some((b) => b.width * b.height > size.width * size.height * 0.3)
  return (
    lines.some(brokenLine) ||
    (lines.length > 0 && lines.length < 10 && (mixed || isCertificate(lines))) ||
    (lines.length > 0 &&
      lines.length < 6 &&
      lines.some((l) => /\b(?:reference\s*no|token no|to view)\b/i.test(l.text)))
  )
}
