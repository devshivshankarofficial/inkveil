import { zlibSync } from 'fflate'
import { assertBounds, type Box, type Size } from './geometry.ts'

export type Raster = Size & { data: Uint8ClampedArray }
export function blackout(pixels: Raster, boxes: Box[]) {
  const { width, height, data } = pixels
  if (data.length !== width * height * 4) throw new Error('Invalid raster.')
  for (const b of boxes) {
    assertBounds(b, pixels)
    for (let y = b.y; y < b.y + b.height; y++) {
      const start = (y * width + b.x) * 4
      const end = start + b.width * 4
      data.fill(0, start, end)
      for (let i = start + 3; i < end; i += 4) data[i] = 255
    }
  }
}

export function checkPixels(pixels: Raster, boxes: Box[]) {
  const { width, data } = pixels
  for (const b of boxes) {
    assertBounds(b, pixels)
    for (let y = b.y; y < b.y + b.height; y++) {
      let i = (y * width + b.x) * 4
      for (let x = 0; x < b.width; x++, i += 4) {
        if (data[i] !== 0 || data[i + 1] !== 0 || data[i + 2] !== 0 || data[i + 3] !== 255)
          throw new Error('An exported redaction was not fully opaque black.')
      }
    }
  }
}

export type FlatPage = Size & { paper: Size; rgb: Uint8Array<ArrayBuffer> }
export function compress(pixels: Raster, paper: Size): FlatPage {
  const { width, height, data } = pixels
  const rgb = new Uint8Array(width * height * 3)
  for (let i = 0, j = 0; i < data.length; i += 4) {
    rgb[j++] = data[i]
    rgb[j++] = data[i + 1]
    rgb[j++] = data[i + 2]
  }
  return { width, height, paper, rgb: zlibSync(rgb, { level: 4 }) as Uint8Array<ArrayBuffer> }
}

/**
 * Tiny PDF 1.4 writer with a fixed object graph. Only dimensions and compressed
 * RGB bytes enter this function. There is no source PDF to append to or overlay.
 * All syntax is ASCII so string lengths are byte lengths in the xref table.
 */
export function imagePdf(pages: FlatPage[]): Blob {
  if (!pages.length) throw new Error('No pages to export.')
  const parts: BlobPart[] = []
  let length = 0
  const offsets = [0]
  function append(data: string | Uint8Array<ArrayBuffer>) {
    parts.push(data)
    length += data.length
  }
  function object(dict: string, stream?: string | Uint8Array<ArrayBuffer>) {
    const id = offsets.length
    offsets.push(length)
    append(id + ' 0 obj\n<< ' + dict)
    if (stream) {
      append(' /Length ' + stream.length + ' >>\nstream\n')
      append(stream)
      append('\nendstream')
    } else append(' >>')
    append('\nendobj\n')
  }
  append('%PDF-1.4\n')
  append(new Uint8Array([37, 226, 227, 207, 211, 10]))
  object('/Type /Catalog /Pages 2 0 R')
  object(
    '/Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      ']',
  )
  for (const { width, height, paper, rgb } of pages) {
    if (
      ![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
      ![paper.width, paper.height].every((n) => Number.isFinite(n) && n >= 0.1 && n <= 14400)
    )
      throw new Error('Invalid page dimensions.')
    const w = paper.width.toFixed(4),
      h = paper.height.toFixed(4)
    const id = offsets.length
    object(
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        w +
        ' ' +
        h +
        '] /Resources << /XObject << /PageImage ' +
        (id + 1) +
        ' 0 R >> >> /Contents ' +
        (id + 2) +
        ' 0 R',
    )
    object(
      '/Type /XObject /Subtype /Image /Width ' +
        width +
        ' /Height ' +
        height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode',
      rgb,
    )
    object('', 'q\n' + w + ' 0 0 ' + h + ' 0 0 cm\n/PageImage Do\nQ')
  }
  const start = length
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const pos of offsets.slice(1)) append(String(pos).padStart(10, '0') + ' 00000 n \n')
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n')
  return new Blob(parts, { type: 'application/pdf' })
}
