import { getDocument } from 'pdfjs-dist'
import { createSurface, toPng, type Page, type Progress } from './document.ts'
import { blackout, checkPixels, compress, imagePdf, type FlatPage } from './raster.ts'
import type { Mark, Size } from './geometry.ts'

export type Format = 'pdf' | 'png'

async function readPixels(blob: Blob, size: Size) {
  const bitmap = await createImageBitmap(blob)
  try {
    if (bitmap.width !== size.width || bitmap.height !== size.height)
      throw new Error('Unexpected image size.')
    const ctx = createSurface(size)
    ctx.drawImage(bitmap, 0, 0)
    const pixels = ctx.getImageData(0, 0, size.width, size.height)
    ctx.canvas.width = 0
    return pixels
  } finally {
    bitmap.close()
  }
}

// Preview OCR and export share the same opaque raster operation.
async function markedPixels(page: Page, marks: Mark[]) {
  const pixels = await readPixels(page.image, page)
  blackout(pixels, marks)
  return pixels
}

export async function markedImage(page: Page, marks: Mark[]) {
  const pixels = await markedPixels(page, marks)
  const ctx = createSurface(page)
  try {
    ctx.putImageData(pixels, 0, 0)
    return await toPng(ctx.canvas)
  } finally {
    ctx.canvas.width = 0
  }
}

// Reopen the completed file using a separate PDF implementation before enabling download.
async function verifyPdf(file: Blob, pages: Size[], marks: Mark[], progress: Progress) {
  const task = getDocument({ data: await file.arrayBuffer(), stopAtErrors: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages !== pages.length || (await pdf.getAttachments()) || (await pdf.getFieldObjects()))
      throw new Error('Unexpected PDF structure.')
    for (const [i, size] of pages.entries()) {
      progress('Checking page ' + (i + 1) + ' of ' + pages.length + '…')
      const p = await pdf.getPage(i + 1)
      const text = await p.getTextContent()
      if (text.items.length || (await p.getAnnotations({ intent: 'any' })).length)
        throw new Error('Unexpected text or annotations.')
      const viewport = p.getViewport({ scale: 1 })
      const ctx = createSurface(size)
      const transform = [size.width / viewport.width, 0, 0, size.height / viewport.height, 0, 0]
      await p.render({ canvas: ctx.canvas, viewport, transform }).promise
      checkPixels(
        ctx.getImageData(0, 0, size.width, size.height),
        marks.filter((m) => m.page === i),
      )
      ctx.canvas.width = 0
      p.cleanup()
    }
  } finally {
    await task.destroy()
  }
}

export async function exportCopy(
  pages: Page[],
  marks: Mark[],
  format: Format,
  progress: Progress,
): Promise<Blob> {
  if (!marks.length || marks.some((m) => !Number.isInteger(m.page) || !pages[m.page]))
    throw new Error('Missing redaction or page.')
  if (format === 'png' && pages.length !== 1) throw new Error('PNG requires a single page.')
  const flattened: FlatPage[] = []
  for (const [index, page] of pages.entries()) {
    progress('Redacting page ' + (index + 1) + ' of ' + pages.length + '…')
    const boxes = marks.filter((m) => m.page === index)
    if (format === 'png') {
      const png = await markedImage(page, boxes)
      progress('Checking exported pixels…')
      checkPixels(await readPixels(png, page), boxes)
      return png
    }
    flattened.push(compress(await markedPixels(page, boxes), page.paper))
  }
  const file = imagePdf(flattened)
  await verifyPdf(file, pages, marks, progress)
  return file
}
