import { needsRepair } from './quality.ts'
import { denseImages, imageBoxes } from './visuals.ts'
import { getDocument, GlobalWorkerOptions, Util, type PageViewport, type PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import decoder from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { bounds, enclose, rotateBox, type Box, type Mark, type Size } from './geometry.ts'
import { groupWords, type Line, type Word } from './detect.ts'
import { asset, pdfResources } from './assets.ts'

GlobalWorkerOptions.workerSrc = asset(workerUrl, 'text/javascript')
prepareZXingModule({ overrides: { locateFile: () => asset(decoder, 'application/wasm') } })
const maxPixels = 12_000_000
const maxEdge = 8192

export type Page = Size & {
  paper: Size
  image: Blob
  lines: Line[]
  codes: Mark[]
  images: Box[]
  dense: Box[]
  repair: boolean
  ocr: boolean
  region?: boolean
  warnings: string[]
}
export type Source = { name: string; sample: boolean; type: 'pdf' | 'image'; pages: Page[] }
export type Progress = (status: string) => void

export class InputError extends Error {}

export function createSurface(size: Size) {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx) throw new Error('This browser could not create a canvas.')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, size.width, size.height)
  return ctx
}

export function toPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode page.'))),
      'image/png',
    ),
  )
}

async function codes(ctx: CanvasRenderingContext2D, page: number): Promise<Mark[]> {
  const { width, height } = ctx.canvas
  const results = await readBarcodes(ctx.getImageData(0, 0, width, height), { tryHarder: true })
  return results
    .filter((code) => code.isValid)
    .map(({ position, symbology }) => {
      const box = enclose(Object.values(position).map((p) => ({ ...p, width: 1, height: 1 })))
      const pad = Math.max(6, 0.065 * Math.max(box.width, box.height))
      const isQR = symbology === 'QRCode'
      // Do not expose, follow or store decoded URLs.
      return {
        ...bounds(box, ctx.canvas, pad),
        page,
        kind: isQR ? 'QR code' : 'Barcode',
        value: 'Page ' + (page + 1),
      }
    })
}

async function freeze(
  ctx: CanvasRenderingContext2D,
  paper: Size,
  page: number,
  lines: Line[],
  warnings: string[],
  images: Box[] = [],
): Promise<Page> {
  const { width, height } = ctx.canvas
  const found = await codes(ctx, page).catch(() => {
    warnings.push('Code scanning failed. Check for barcodes and QR codes manually.')
    return []
  })
  const dense = denseImages(ctx)
  const image = await toPng(ctx.canvas)
  ctx.canvas.width = 0
  return {
    paper,
    width,
    height,
    image,
    lines,
    codes: found,
    images,
    dense,
    repair:
      needsRepair(lines, images, { width, height }) ||
      (!lines.length && !!images.length && !!found.length),
    ocr: false,
    warnings,
  }
}

async function pdfLines(p: PDFPageProxy, view: PageViewport) {
  const { items, styles } = await p.getTextContent()
  const measure = document.createElement('canvas').getContext('2d')!
  const groups: Word[][] = [[], [], [], []]
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue
    const [a, b, c, d, tx, ty] = Util.transform(view.transform, item.transform)
    const style = styles[item.fontName]
    const h = Math.hypot(c, d)
    const w = item.width * view.scale
    if (!h || !w) continue
    const above = Math.min(1.15, Math.max(0.82, style?.ascent || 0.86)) * h
    const below = Math.max(0.24, Math.min(0.42, -style?.descent || 0.25)) * h
    // Work in each line's reading direction so a 90° page retains its words,
    // columns and font-height padding. Convert to page coordinates at hit time.
    const angle = Math.atan2(b, a)
    const turns = (Math.round(angle / (Math.PI / 2)) + 4) % 4
    const words = groups[turns]
    const { x, y } = rotateBox({ x: tx, y: ty, width: 0, height: 0 }, -turns)
    if (Math.abs(Math.sin(angle * 2)) > 0.001 || item.dir !== 'ltr') {
      const local = angle - (turns * Math.PI) / 2
      const corners = [0, w].flatMap((along) =>
        [-above, below].map((across) => ({
          x: x + along * Math.cos(local) - across * Math.sin(local),
          y: y + along * Math.sin(local) + across * Math.cos(local),
          width: 0,
          height: 0,
        })),
      )
      words.push({ ...enclose(corners), text: item.str.trim() })
      continue
    }

    // PDF.js gives a run width, not individual glyph advances. Estimate relative
    // positions with the fallback font, then rescale to the measured PDF width.
    measure.font = '100px ' + (style?.fontFamily ?? 'sans-serif')
    const chunks = item.str.match(/\s+|\S+/gu) ?? []
    const advances = chunks.map((t) => measure.measureText(t).width)
    const total = advances.reduce((a, b) => a + b, 0)
    if (!total) continue
    let dx = 0
    chunks.forEach((text, i) => {
      const width = (w * advances[i]) / total
      if (text.trim()) words.push({ text, x: x + dx, y: y - above, width, height: above + below })
      dx += width
    })
  }
  return groups.flatMap((words, turns) => groupWords(words).map((line) => ({ ...line, turns })))
}

function validSize({ width, height }: Size) {
  return [width, height].every((n) => Number.isFinite(n) && n >= 1 && n <= 14400)
}

async function readPdf(file: Blob, progress: Progress) {
  const task = getDocument({
    data: await file.arrayBuffer(),
    stopAtErrors: true,
    enableXfa: false,
    ...pdfResources,
    useSystemFonts: false,
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 30) throw new InputError('Choose a PDF with 30 pages or fewer.')
    if (pdf.isPureXfa)
      throw new InputError('Dynamic XFA forms are unsupported. Open a printed PDF copy.')
    const pages: Page[] = []
    let pixels = 0
    for (let i = 0; i < pdf.numPages; i++) {
      progress('Reading page ' + (i + 1) + ' of ' + pdf.numPages + '…')
      const p = await pdf.getPage(i + 1)
      const { width, height } = p.getViewport({ scale: 1 })
      if (!validSize({ width, height })) throw new InputError('This page size is unsupported.')
      const scale = Math.min(
        2.5,
        Math.sqrt(maxPixels / (width * height)),
        maxEdge / Math.max(width, height),
      )
      const view = p.getViewport({ scale })
      const size = { width: Math.ceil(view.width), height: Math.ceil(view.height) }
      pixels += size.width * size.height
      if (pixels > 95_000_000)
        throw new InputError('This PDF is too large to edit here. Try a shorter file.')
      const ctx = createSurface(size)
      await p.render({ canvas: ctx.canvas, viewport: view, recordImages: true }).promise
      const warnings: string[] = []
      const lines = await pdfLines(p, view).catch(() => {
        warnings.push('Text extraction failed. Try scanning this page with OCR.')
        return []
      })
      pages.push(
        await freeze(ctx, { width, height }, i, lines, warnings, imageBoxes(p.imageCoordinates, size)),
      )
      p.cleanup()
    }
    return pages
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException')
      throw new InputError('This PDF is locked. Choose an unlocked copy.')
    throw error
  } finally {
    await task.destroy()
  }
}

async function readImage(file: Blob) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { width, height } = bitmap
    if (!validSize(bitmap) || width * height > 20_000_000 || Math.max(width, height) > maxEdge)
      throw new InputError('Choose an image up to 20 megapixels and 8,192 pixels per side.')
    const ctx = createSurface(bitmap)
    ctx.drawImage(bitmap, 0, 0)
    return [await freeze(ctx, { width: width * 0.75, height: height * 0.75 }, 0, [], [])]
  } finally {
    bitmap.close()
  }
}

export async function openFile(file: File, sample: boolean, progress: Progress): Promise<Source> {
  if (file.size > 40 * 1024 * 1024) throw new InputError('Choose a file up to 40 MB.')
  const magic = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const isPdf = String.fromCharCode(...magic).startsWith('%PDF-')
  const jpeg = magic[0] === 255 && magic[1] === 216 && magic[2] === 255
  const png = magic[0] === 137 && magic[1] === 80 && magic[2] === 78 && magic[3] === 71
  if (!isPdf && !jpeg && !png) throw new InputError('Open a PDF, PNG or JPEG file.')
  try {
    const pages = await (isPdf ? readPdf(file, progress) : readImage(file))
    return { name: file.name, type: isPdf ? 'pdf' : 'image', sample, pages }
  } catch (error) {
    if (error instanceof InputError) throw error
    throw new InputError('Could not read this file. Try a different PDF, PNG or JPEG.')
  }
}
