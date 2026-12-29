import { isProfile } from './visuals.ts'
import { brokenLine } from './quality.ts'
import type { Worker as OCRWorker, PSM as Segmentation } from 'tesseract.js'
import { captionAreas } from './captions.ts'
import { ocrResources } from './assets.ts'
import { type Page, InputError, type Progress, createSurface, toPng } from './document.ts'
import { bounds, rotateBox, type Box } from './geometry.ts'
import { groupWords, toLine, type Line, type Word } from './text.ts'

export type Language = 'eng' | 'hin'
export type Scope = 'page' | 'missing' | 'all' | 'region'

function overlaps(a: Box, b: Box) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 && w * h > 0.45 * Math.min(a.width * a.height, b.width * b.height)
}

// Keep native PDF words and previously recognized text outside the new scan. A
// rescan can replace an earlier OCR reading, but it never erases a native word.
export function combineText(lines: Line[], incoming: Word[], replaceOCR = false) {
  const previous = lines.flatMap((l) =>
    l.words.map((w) => ({ word: w, box: rotateBox(w, l.turns ?? 0) })),
  )
  const additions = incoming.filter(
    (word) =>
      !previous.some(
        (old) => (!replaceOCR || old.word.confidence === undefined) && overlaps(old.box, word),
      ),
  )
  if (!additions.length) return lines
  const preserved = lines.flatMap((l) => {
    const words = replaceOCR
      ? l.words.filter(
          (w) =>
            w.confidence === undefined ||
            !additions.some((a) => overlaps(rotateBox(w, l.turns ?? 0), a)),
        )
      : l.words
    return words.length ? [{ ...toLine(words), turns: l.turns }] : []
  })
  const native = preserved.filter((l) => l.turns || l.words.some((w) => w.confidence === undefined))
  const recognized = preserved.filter((l) => !native.includes(l)).flatMap((l) => l.words)
  return [...native, ...groupWords([...recognized, ...additions])].sort((a, b) => a.y - b.y || a.x - b.x)
}

// Enlarge small print with white padding. A dark caption can be read with the
// same page coordinates after inverting the crop. The source raster is unchanged.
async function crop(page: Page, box: Box) {
  const bitmap = await createImageBitmap(page.image)
  const scale = Math.min(3, 1800 / Math.max(box.width, box.height))
  const width = Math.max(1, Math.round(box.width * scale))
  const height = Math.max(1, Math.round(box.height * scale))
  const pad = 24
  const ctx = createSurface({ width: width + 2 * pad, height: height + 2 * pad })
  try {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, box.x, box.y, box.width, box.height, pad, pad, width, height)
    const img = ctx.getImageData(pad, pad, width, height)
    let total = 0
    for (let i = 0; i < img.data.length; i += 4) total += img.data[i + 1]
    if (total / width / height < 112) {
      for (let i = 0; i < img.data.length; i += 4)
        for (let c = 0; c < 3; c++) img.data[i + c] = 255 - img.data[i + c]
      ctx.putImageData(img, pad, pad)
    }
    return {
      image: await toPng(ctx.canvas),
      map: (x: number, y: number) => ({
        x: box.x + ((x - pad) * box.width) / width,
        y: box.y + ((y - pad) * box.height) / height,
      }),
    }
  } finally {
    bitmap.close()
    ctx.canvas.width = 0
  }
}

async function read(worker: OCRWorker, page: Page, mode: Segmentation, box?: Box) {
  const { image, map } = box
    ? await crop(page, box)
    : { image: page.image, map: (x: number, y: number) => ({ x, y }) }
  await worker.setParameters({ tessedit_pageseg_mode: mode })
  const { data } = await worker.recognize(image, {}, { blocks: true })
  const words: Word[] = []
  for (const block of data.blocks ?? [])
    for (const p of block.paragraphs)
      for (const l of p.lines)
        for (const word of l.words) {
          const { x0, y0, x1, y1 } = word.bbox
          const a = map(x0, y0),
            b = map(x1, y1)
          const rect = bounds({ ...a, width: b.x - a.x, height: b.y - a.y }, page)
          const text = word.text.trim()
          if (text && rect.width && rect.height && /[\p{L}\p{N}@#]/u.test(text))
            words.push({ ...rect, text, confidence: word.confidence })
        }
  return words
}

async function captions(page: Page) {
  const scale = Math.min(1, 900 / Math.max(page.width, page.height))
  const width = Math.max(1, Math.round(page.width * scale)),
    height = Math.max(1, Math.round(page.height * scale))
  const ctx = createSurface({ width, height })
  const bitmap = await createImageBitmap(page.image)
  try {
    ctx.drawImage(bitmap, 0, 0, width, height)
    return captionAreas(ctx.getImageData(0, 0, width, height), page)
  } finally {
    bitmap.close()
    ctx.canvas.width = 0
  }
}

function tableArea(page: Page, words: Word[]): Box | undefined {
  const name = words.find(
    (w) =>
      /^name$/i.test(w.text) &&
      words.some(
        (u) => /^(age|gender|sex)$/i.test(u.text) && u.x > w.x && Math.abs(u.y - w.y) < w.height,
      ),
  )
  if (!name) return
  const top = name.y - 1.2 * name.height
  const bottom = words
    .filter((w) => w.y > name.y + 2 * name.height && /^(?:transaction|payment|fare|total)/i.test(w.text))
    .sort((a, b) => a.y - b.y)[0]?.y
  return bounds(
    {
      x: 0,
      y: top,
      width: page.width,
      height: Math.min(name.height * 28, (bottom ?? page.height) - top),
    },
    page,
  )
}

type Options = {
  pages: Page[]
  indices: number[]
  language: Language
  area?: Box
  signal: AbortSignal
  progress: Progress
  onPage: (index: number, page: Page) => void
}
export async function scanPages({ pages, indices, language, area, signal, progress, onPage }: Options) {
  progress('Loading ' + (language === 'eng' ? 'English' : 'Hindi + English') + ' OCR…')
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  signal.throwIfAborted()
  const failure = Promise.withResolvers<never>()
  let active = true,
    label = ''
  const cancel = () => failure.reject(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  const { models, ...resources } = ocrResources(language)
  const starting = createWorker(models, OEM.LSTM_ONLY, {
    ...resources,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: (m) => {
      if (active && m.status === 'recognizing text')
        progress(label + ' · ' + Math.round(m.progress * 100) + '%')
    },
    errorHandler: failure.reject,
  })
  let timeout: number
  const restartTimer = () => {
    clearTimeout(timeout)
    timeout = window.setTimeout(
      () => failure.reject(new InputError('OCR timed out. Try a smaller area.')),
      90000,
    )
  }
  restartTimer()
  try {
    const worker = await Promise.race([starting, failure.promise])
    for (const index of indices) {
      signal.throwIfAborted()
      restartTimer()
      const page = pages[index]
      label = 'Reading page ' + (index + 1) + ' of ' + pages.length
      progress(label + '…')
      const words = await Promise.race([
        read(worker, page, area ? PSM.SINGLE_BLOCK : PSM.SPARSE_TEXT, area),
        failure.promise,
      ])
      // A QR pattern can otherwise contribute dozens of spurious OCR fragments.
      const readable = words.filter((word) => !page.codes.some((code) => overlaps(code, word)))
      // Keep valid native runs. A faulty Unicode map must not keep
      // better OCR from entering the search index at the same coordinates.
      const prior =
        page.repair && !area
          ? page.lines.filter(
              (l) => !brokenLine(l) || !readable.some((w) => overlaps(rotateBox(l, l.turns ?? 0), w)),
            )
          : page.lines
      let lines = combineText(prior, readable, true)
      if (!area && isProfile(lines)) {
        label = 'Checking form columns on page ' + (index + 1)
        progress(label + '…')
        const extra = await Promise.race([read(worker, page, PSM.AUTO), failure.promise])
        lines = combineText(
          lines,
          extra.filter((w) => !page.codes.some((c) => overlaps(w, c))),
        )
      }
      const table = !area ? tableArea(page, readable) : undefined
      const regions = table
        ? [table]
        : !area && words.length < 40 && !page.codes.length
          ? await captions(page)
          : []
      for (const region of regions) {
        signal.throwIfAborted()
        label = (table ? 'Checking passenger rows' : 'Reading captions') + ' on page ' + (index + 1)
        progress(label + '…')
        const extra = await Promise.race([read(worker, page, PSM.SINGLE_BLOCK, region), failure.promise])
        lines = combineText(
          lines,
          extra.filter((w) => (w.confidence ?? 0) >= (table ? 35 : 55)),
        )
      }
      signal.throwIfAborted()
      if (area && !readable.length)
        throw new InputError(
          'No text recognized in this area. Try a tighter crop or draw a redaction box.',
        )
      onPage(index, { ...page, lines, ocr: page.ocr || !area, region: area ? true : page.region })
    }
  } finally {
    active = false
    clearTimeout(timeout!)
    signal.removeEventListener('abort', cancel)
    void starting.then((worker) => worker.terminate()).catch(() => {})
  }
}
