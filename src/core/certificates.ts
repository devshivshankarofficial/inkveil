import { bounds, enclose, rotateBox, type Kind, type Mark, type Size } from './geometry.ts'
import { makeHit, type Line } from './text.ts'

// PDF producers can map a Devanagari syllable to several runs or a missing
// glyph. Use compacted text only as evidence. Never use its offsets for boxes.
const compact = (text: string) => text.replace(/[\s\-\u0000-\u001f\u200b-\u200f\ufffd]/g, '')
const documentCode = /\b[A-Z][A-Z0-9-]{1,13}\s*\/\s*\d{4}\s*\/\s*[A-Z0-9-]{3,}\b/gi
const reference =
  /(?:\b(?:reference|ref\.?|certificate|serial)\s*(?:number|no\.?|id|#)\s*[:#-]?\s*)([a-z0-9][a-z0-9._\/-]{3,})/gi
const token =
  /\b(?:token|verification|access|validation|security)\s*(?:no\.?|number|id|code|pin|key)?\s*[:#-]?\s*([a-z0-9][a-z0-9.\/-]{3,})/gi
const url = /\b(?:https?:\/\/|www\.)[^\s<>]+/gi
const stamp = /[\d०-९]{1,4}[./-][\d०-९]{1,2}[./-][\d०-९]{1,4}(?:\s+[\d:]{4,8}(?:\s*[+\-][\d:']+)?)?/
export function isCertificate(lines: Line[]) {
  const text = lines.map((l) => l.text).join('\n')
  return (
    /प्रमाणपत्र|प्रमाणितकियाजाता|जातिप्रमाण|क्रीमीलेयर/.test(compact(text)) ||
    (/\b(?:reference\s*no|certificate (?:no|number)|digitally signed by)\b/i.test(text) &&
      /\b(?:token\s*(?:no|number)|to view|digitally signed by|this is to certify)\b/i.test(text)) ||
    (/\b[A-Z][A-Z0-9-]{1,13}\s*\/\s*\d{4}\s*\/\s*\d{3,}/i.test(text) && /[\u0900-\u097f]/.test(text))
  )
}
export function certificateFields(lines: Line[], page: number, size: Size) {
  const hits: Mark[] = []
  const cert = isCertificate(lines)
  for (const line of lines) {
    const text = line.text
    function matchAt(start: number, length: number, kind: Kind) {
      const hit = makeHit(line, start, length, kind, page, size)
      if (hit) hits.push(hit)
    }
    for (const m of text.matchAll(reference)) {
      if (/\d/.test(m[1]))
        matchAt(
          m.index + m[0].length - m[1].length,
          m[1].length,
          /cert/i.test(m[0]) ? 'Certificate number' : 'Reference number',
        )
    }
    for (const m of text.matchAll(documentCode)) matchAt(m.index, m[0].length, 'Certificate number')
    if (cert || /token|verif|to view|validate|ref(?:erence)? no\b/i.test(text)) {
      for (const m of text.matchAll(url)) matchAt(m.index, m[0].length, 'Verification link')
      for (const m of text.matchAll(token))
        if (/[0-9]/.test(m[1]) || /[:#]/.test(m[0]) || /^[A-Z]{5,}$/.test(m[1]))
          matchAt(m.index + m[0].length - m[1].length, m[1].length, 'Verification token')
    }
    const signer = text.match(/(?:digitally\s+)?signed by\s*[:：-]?\s*(.+)/i)
    if (signer)
      matchAt(signer.index! + signer[0].length - signer[1].length, signer[1].length, 'Signed by')
    if (!cert) continue
    const normalized = compact(text)
    if (/प्रमाण(?:पत्र)?(?:संख्या|क्रमांक)/.test(normalized)) {
      const id = text.match(/[A-Z0-9०-९][A-Z0-9०-९.\/-]{3,}/i)
      if (id) matchAt(id.index!, id[0].length, 'Certificate number')
    }
    const printed = text.match(stamp)
    if (printed) matchAt(printed.index!, printed[0].length, 'Issue date')
    if (/^(?:स्थान|जगह|ान[:：]|place\b)/i.test(normalized)) {
      const separator = text.search(/[:：]/)
      const start = separator >= 0 ? separator + 1 : text.indexOf(' ') + 1
      matchAt(start, text.length - start, 'Place')
    }
    if (
      /क्रीमीलेयर|पिछड़ावर्ग|जातिप्रमाणपत्र|\b(?:non.creamy layer|caste certificate)\b/i.test(
        normalized + ' ' + text,
      )
    )
      matchAt(0, text.length, 'Category')
  }
  if (!cert) return hits
  // Names, kinship, community and address may run together through several
  // lines or change scripts mid-word. Cover the prose as a reviewable area,
  // rather than extract or infer anyone's attributes from it.
  for (const turns of new Set(lines.map((l) => l.turns ?? 0))) {
    const ordered = lines.filter((l) => (l.turns ?? 0) === turns).sort((a, b) => a.y - b.y)
    const body: Line[] = []
    let started = false
    function emit() {
      if (!body.length) return
      const box = enclose(body)
      const h = Math.max(...body.map((l) => l.height))
      const b = rotateBox(
        { x: box.x - h * 0.5, y: box.y - h * 0.34, width: box.width + h, height: box.height + h * 0.68 },
        turns,
      )
      hits.push({
        ...bounds(b, size),
        page,
        kind: 'Certificate details',
        value: 'Personal details · review entire block',
      })
      body.length = 0
    }
    for (const line of ordered) {
      const s = compact(line.text)
      const prose =
        /प्रमा.{0,3}तकियाजाता|माताका?नाम|पिताका?नाम|निवासी|ग्राम|\b(?:this is to certify|son of|daughter of|resident of)\b/i.test(
          s + ' ' + line.text,
        )
      const end =
        /^(?:स्थान|दिनांक|ान[:：]|हस्ताक्षर|\(हस्ताक्षर|reference|digitally|date[:：]|place[:：]|token)/i.test(
          s,
        )
      if (end || (!prose && line.text.length < 40 && stamp.test(s))) {
        emit()
        started = false
        continue
      }
      if (body.length && line.y - body.at(-1)!.y > line.height * 2.4) {
        emit()
        started = false
      }
      const longText = (s.match(/[\u0900-\u097f]/g) ?? []).length > 22
      const transcription = /\([A-Za-z.'-]+(?:\s+[A-Za-z.'-]+){1,4}\)/.test(line.text)
      if (prose || (longText && s.length > 43) || transcription) started = true
      if (started && s.length > 1) body.push(line)
    }
    emit()
  }
  return hits
}
